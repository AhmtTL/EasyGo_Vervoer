import type { Prisma } from "@/generated/prisma/client";
import { refundTaken, splitRefund } from "@/domain/cancellation";
import { toLocal } from "@/domain/local-time";
import { CheckoutError, type Checkout, type ProviderPayment, type ProviderRefund } from "@/integrations/checkout";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import type { Db } from "@/server/db";
import { notifyStaff } from "@/server/expire-proposals";
import { enqueue } from "@/server/outbox";
import { nextCreditNumber } from "@/server/sequence";

type Tx = Prisma.TransactionClient;
const lock = (tx: Tx, bookingId: string) => tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;

interface RefundInput {
  rideId: string;
  cancellationId: string | null;
  cents: number;
  reason: string;
  requestedById: string | null;
}

/**
 * Yalnız bu rite dağıtılmış ve henüz geri verilmemiş para için iade açar. Çevrim içi ödeme sağlayıcıdan,
 * araçta alınan ödeme banka havalesiyle geri verilir. Çağıran rezervasyon satırını kilitlemiş olmalıdır.
 */
export async function requestRefund(tx: Tx, { rideId, cancellationId, cents, reason, requestedById }: RefundInput): Promise<number> {
  const allocations = await tx.allocation.findMany({
    where: { rideId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { refunds: { select: { status: true, amountCents: true } }, settlement: { select: { method: true, paymentAttempt: { select: { provider: true, reviews: { where: { kind: "CHARGEBACK" }, select: { id: true } } } } } } },
  });
  // EC-31: bankanın geri aldığı para için kendiliğinden ikinci iade açılmaz.
  const parts = allocations.filter((item) => !item.settlement.paymentAttempt?.reviews.length).map((item) => ({ ...item, available: item.amountCents - refundTaken(item.refunds) }));
  const chosen = splitRefund(cents, parts);
  for (const { part, amountCents } of chosen) {
    const online = part.settlement.method === "ONLINE";
    const id = crypto.randomUUID();
    await tx.refund.create({
      data: {
        id,
        allocationId: part.id,
        rideId,
        cancellationId,
        channel: online ? "PROVIDER" : "BANK",
        provider: online ? part.settlement.paymentAttempt!.provider : null,
        idempotencyKey: `refund:${id}`,
        amountCents,
        reason,
        // Elle iadede kanıt alanı zorunludur; ödeme yapılana kadar boş metindir.
        evidenceNote: online ? null : "",
        requestedById,
      },
    });
  }
  return chosen.reduce((sum, item) => sum + item.amountCents, 0);
}

const withPayment = { allocation: { include: { settlement: { include: { paymentAttempt: true, documents: { where: { type: "INVOICE" } } } } } } } satisfies Prisma.RefundInclude;
const loadRefund = (db: Pick<Tx, "refund">, id: string) => db.refund.findUnique({ where: { id }, include: withPayment });
type Loaded = NonNullable<Awaited<ReturnType<typeof loadRefund>>>;
const open = ["REQUESTED", "PENDING"] as const;

/** Para gerçekten geri verildiğinde tek düzeltme belgesi ve tek ileti. Özgün fatura değişmez. */
async function settled(tx: Tx, refund: Loaded) {
  const { bookingId } = refund.allocation;
  const [invoice] = refund.allocation.settlement.documents;
  const issuedAt = new Date();
  const document = await tx.document.create({
    data: {
      bookingId,
      type: "CREDIT_NOTE",
      number: await nextCreditNumber(tx, toLocal(issuedAt.toISOString()).date.slice(0, 4)),
      sourceType: "REFUND",
      sourceId: refund.id,
      refundId: refund.id,
      previousDocumentId: invoice!.id,
      locale: invoice!.locale,
      totalCents: refund.amountCents,
      vatBps: invoice!.vatBps,
      issuedAt,
    },
  });
  await enqueue(tx, { eventKey: `refund-completed:${refund.id}`, type: "refund.completed", payload: { bookingId, documentId: document.id } });
}

/** Sağlayıcıda okunan iade durumunu bir kez işler. */
async function applyRefund(db: Db, id: string, result: ProviderRefund): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const found = await loadRefund(tx, id);
      if (!found) return;
      const { bookingId } = found.allocation;
      await lock(tx, bookingId);
      const refund = (await loadRefund(tx, id))!;
      if (!(open as readonly string[]).includes(refund.status)) return;
      if (result.amountCents !== refund.amountCents) {
        await tx.refund.update({ where: { id }, data: { status: "REVIEW", providerRefundId: result.id, failureCode: "AMOUNT_MISMATCH" } });
        await tx.paymentReview.createMany({ data: [{ kind: "REFUND_MISMATCH", sourceKey: `REFUND_MISMATCH:${id}`, bookingId, paymentAttemptId: refund.allocation.settlement.paymentAttemptId, receivedCents: Number.isInteger(result.amountCents) ? result.amountCents : null, currency: "EUR", detail: result.id }], skipDuplicates: true });
        return notifyStaff(tx, bookingId, "refund.failed");
      }
      await tx.refund.update({ where: { id }, data: { status: result.status, providerRefundId: result.id, failureCode: result.status === "FAILED" ? "PROVIDER_FAILED" : null, settledAt: result.status === "SUCCEEDED" ? new Date() : null, updatedAt: new Date() } });
      if (result.status === "SUCCEEDED") await settled(tx, refund);
      if (result.status === "FAILED" || result.status === "CANCELED") await notifyStaff(tx, bookingId, "refund.failed");
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}

/**
 * Tek iadeyi ilerletir. Sağlayıcıda kaydımıza ait bir iade varsa o benimsenir; yeni istek ancak yoksa ve
 * aynı tekillik anahtarıyla gider. Yanıt kaybolursa iade açık kalır ve sonraki turda önce yine sorulur (EC-17).
 */
export async function advanceRefund(db: Db, checkout: Checkout, id: string): Promise<void> {
  const refund = await loadRefund(db, id);
  if (!refund || refund.channel !== "PROVIDER" || !(open as readonly string[]).includes(refund.status)) return;
  const paymentId = refund.allocation.settlement.paymentAttempt!.providerPaymentId!;
  try {
    const known = (await checkout.refunds(paymentId)).find((item) => item.refundId === id || item.id === refund.providerRefundId);
    if (known) return await applyRefund(db, id, known);
    if (refund.providerRefundId) return void (await db.refund.update({ where: { id }, data: { updatedAt: new Date() } }));
    const booking = await db.booking.findUniqueOrThrow({ where: { id: refund.allocation.bookingId }, select: { ref: true } });
    await applyRefund(db, id, await checkout.refund({ refundId: id, paymentId, amountCents: refund.amountCents, description: `EasyGo Vervoer ${booking.ref}`, idempotencyKey: refund.idempotencyKey }));
  } catch (error) {
    const rejected = error instanceof CheckoutError && error.rejected;
    console.error("iade ilerletilemedi:", (error as { code?: string }).code ?? (error as Error).name);
    const { count } = await db.refund.updateMany({ where: { id, status: { in: [...open] } }, data: { ...(rejected && { status: "FAILED" }), failureCode: rejected ? "PROVIDER_REJECTED" : "NO_ANSWER", updatedAt: new Date() } });
    if (rejected && count) await db.$transaction((tx) => notifyStaff(tx, refund.allocation.bookingId, "refund.failed"));
  }
}

/** Yeni iade hemen, bekleyen iade aralıklarla sorulur. */
export async function processRefunds(db: Db, getCheckout: () => Checkout, limit = 10): Promise<number> {
  const due = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM refunds
    WHERE channel = 'PROVIDER' AND status IN ('REQUESTED', 'PENDING')
      AND ((status = 'REQUESTED' AND failure_code IS NULL)
        OR updated_at < now() - CASE WHEN created_at > now() - interval '1 hour' THEN interval '2 minutes' ELSE interval '30 minutes' END)
    ORDER BY updated_at LIMIT ${limit}`;
  if (!due.length) return 0;
  const checkout = getCheckout();
  for (const { id } of due) await advanceRefund(db, checkout, id);
  return due.length;
}

async function lockRefund(tx: Tx, id: string) {
  const found = await loadRefund(tx, id);
  if (!found) throw new ApiError(404, "NOT_FOUND");
  await lock(tx, found.allocation.bookingId);
  return (await loadRefund(tx, id))!;
}

/** Başarısız iadenin yerine yenisi açılır; eski kayıt durur. Hak kalmadıysa ikinci iade açılmaz. */
async function replaceable(tx: Tx, refund: Loaded) {
  if (refund.status !== "FAILED" && refund.status !== "CANCELED") throw new ApiError(409, "REFUND_OPEN");
  const siblings = await tx.refund.findMany({ where: { allocationId: refund.allocationId }, select: { status: true, amountCents: true } });
  if (refund.allocation.amountCents - refundTaken(siblings) < refund.amountCents || (await tx.refund.findFirst({ where: { allocationId: refund.allocationId, cancellationId: refund.cancellationId, amountCents: refund.amountCents, createdAt: { gt: refund.createdAt }, status: { notIn: ["FAILED", "CANCELED"] } }, select: { id: true } }))) throw new ApiError(409, "REFUND_DONE");
}

export async function retryRefund(tx: Tx, actor: StaffActor, id: string): Promise<string> {
  const refund = await lockRefund(tx, id);
  await replaceable(tx, refund);
  if (refund.channel !== "PROVIDER") throw new ApiError(409, "REFUND_OPEN");
  const next = crypto.randomUUID();
  await tx.refund.create({ data: { id: next, allocationId: refund.allocationId, rideId: refund.rideId, cancellationId: refund.cancellationId, channel: "PROVIDER", provider: refund.provider, idempotencyKey: `refund:${next}`, amountCents: refund.amountCents, reason: refund.reason, requestedById: actor.id } });
  await audit(tx, actor, { action: "refund.retried", targetType: "booking", targetId: refund.allocation.bookingId, after: { amountCents: refund.amountCents } });
  return next;
}

/** Banka havalesi gibi elle yapılan iade; kanıt notu olmadan tamamlanmış sayılmaz. */
export async function settleByHand(tx: Tx, actor: StaffActor, id: string, evidenceNote: string): Promise<string> {
  const refund = await lockRefund(tx, id);
  const paid = { status: "SUCCEEDED" as const, settledAt: new Date(), evidenceNote };
  let target = refund;
  if ((refund.channel === "BANK" && refund.status === "REQUESTED") || refund.status === "REVIEW") {
    await tx.refund.update({ where: { id }, data: { ...paid, failureCode: null } });
  } else {
    await replaceable(tx, refund);
    const next = crypto.randomUUID();
    await tx.refund.create({ data: { ...paid, id: next, allocationId: refund.allocationId, rideId: refund.rideId, cancellationId: refund.cancellationId, channel: "BANK", idempotencyKey: `refund:${next}`, amountCents: refund.amountCents, reason: refund.reason, requestedById: actor.id } });
    target = { ...refund, id: next };
  }
  await settled(tx, target);
  await audit(tx, actor, { action: "refund.by_hand", targetType: "booking", targetId: refund.allocation.bookingId, after: { amountCents: refund.amountCents }, reason: evidenceNote });
  return target.id;
}

/** EC-31: özgün hareket ve iadeler durur; yönetici incelemesi açılır. */
export async function reviewChargeback(tx: Tx, attempt: { id: string; bookingId: string; settlementId: string }, payment: ProviderPayment): Promise<void> {
  const { count } = await tx.paymentReview.createMany({ data: [{ kind: "CHARGEBACK", sourceKey: `CHARGEBACK:${attempt.id}:${payment.chargedBackCents}`, bookingId: attempt.bookingId, paymentAttemptId: attempt.id, settlementId: attempt.settlementId, receivedCents: payment.chargedBackCents, currency: "EUR", detail: payment.id }], skipDuplicates: true });
  if (count) await notifyStaff(tx, attempt.bookingId, "payment.review");
}

/**
 * Dünün çevrim içi tahsilatını sağlayıcıdaki tutarla karşılaştırır. Ödeme, iade ve ters ibraz aynı okumada denetlenir;
 * fark varsa kayıt açık kalır. Aynı gün ikinci kez yazılmaz.
 */
export async function reconcile(db: Db, getCheckout: () => Checkout, { start, end }: { start: Date; end: Date }): Promise<void> {
  const settlements = await db.settlement.findMany({ where: { method: "ONLINE", receivedAt: { gte: start, lt: end } }, include: { paymentAttempt: true, allocations: { include: { refunds: { where: { status: "SUCCEEDED", channel: "PROVIDER" } } } } } });
  if (!settlements.length) return;
  const checkout = getCheckout();
  const key = { provider: checkout.provider, environment: checkout.environment, periodStart: start, periodEnd: end };
  if (await db.reconciliationRun.findUnique({ where: { provider_environment_periodStart_periodEnd: key }, select: { id: true } })) return;
  let [expected, provider] = [0, 0];
  const different: string[] = [];
  for (const item of settlements) {
    const attempt = item.paymentAttempt!;
    const payment = await checkout.get(attempt.providerPaymentId!);
    const refunds = await checkout.refunds(attempt.providerPaymentId!);
    const ours = item.amountCents - item.allocations.flatMap((part) => part.refunds).reduce((sum, refund) => sum + refund.amountCents, 0);
    const theirs = payment?.status === "PAID" ? payment.amountCents - payment.chargedBackCents - refunds.filter((refund) => refund.status === "SUCCEEDED").reduce((sum, refund) => sum + refund.amountCents, 0) : 0;
    expected += ours;
    provider += theirs;
    if (ours !== theirs) different.push(attempt.providerPaymentId!);
    if (payment?.chargedBackCents) await db.$transaction((tx) => reviewChargeback(tx, { id: attempt.id, bookingId: attempt.bookingId, settlementId: item.id }, payment));
  }
  await db.reconciliationRun.createMany({ data: [{ ...key, expectedCents: expected, providerCents: provider, differenceCents: provider - expected, status: different.length ? "OPEN" : "RESOLVED", note: different.join(", ").slice(0, 500) || null }], skipDuplicates: true });
}

/** Sağlayıcı ile kayıtlarımızın tutmadığı günler. */
export const openDifferences = async (db: Db) =>
  (await db.reconciliationRun.findMany({ where: { status: "OPEN" }, orderBy: { periodStart: "desc" }, take: 10 })).map((run) => ({ id: run.id, date: toLocal(run.periodStart.toISOString()).date, expectedCents: run.expectedCents, providerCents: run.providerCents, note: run.note }));

export async function closeDifference(tx: Tx, actor: StaffActor, id: string, resolution: string): Promise<string> {
  const run = await tx.reconciliationRun.findUnique({ where: { id } });
  if (!run) throw new ApiError(404, "NOT_FOUND");
  if (run.status !== "OPEN") throw new ApiError(409, "ALREADY_DECIDED");
  await tx.reconciliationRun.update({ where: { id }, data: { status: "RESOLVED", note: [run.note, resolution].filter(Boolean).join(" · ") } });
  await audit(tx, actor, { action: "payment.difference_closed", targetType: "payment", targetId: id, reason: resolution });
  return id;
}
