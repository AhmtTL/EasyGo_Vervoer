import type { PaymentReviewKind, Prisma } from "@/generated/prisma/client";
import { toLocal } from "@/domain/local-time";
import { allocate, openTotal, paymentState, rideBalances } from "@/domain/payment";
import type { Checkout, ProviderPayment } from "@/integrations/checkout";
import type { TokenPurpose } from "@/generated/prisma/client";
import { reviewChargeback } from "@/server/refunds";
import { issueToken, tokenFor } from "@/server/action-token";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import { sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";
import { documentView, issueInvoice } from "@/server/documents";
import { getEnv } from "@/server/env";
import { notifyStaff } from "@/server/expire-proposals";
import { enqueue } from "@/server/outbox";
import { quoteRides } from "@/server/trips";

type Tx = Prisma.TransactionClient;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Ödeme bağlantısı son yolculuktan sonra bu kadar gün geçerlidir; borç kapanınca hemen kapanır. */
const LINK_DAYS = 30;
const REMINDER_MINUTES = 30;
/** Sonucu bilinmeyen istek bu süre içinde aynı anahtarla yinelenir. */
const RETRY_MINUTES = 30;
const unfinished = ["CREATED", "OPEN", "PENDING", "UNKNOWN"] as const;

export const withMoney = {
  rides: { orderBy: { seq: "asc" }, include: { allocations: { select: { amountCents: true } }, acceptedQuoteRide: { include: quoteRides.rides.include } } },
  paymentAttempts: { orderBy: { createdAt: "desc" }, take: 1 },
  paymentReviews: { where: { status: "OPEN" }, select: { id: true } },
} satisfies Prisma.BookingInclude;
type WithMoney = Prisma.BookingGetPayload<{ include: typeof withMoney }>;

export const balancesOf = (booking: Pick<WithMoney, "rides">) => rideBalances(booking.rides.map((ride) => ({ ...ride, grossCents: ride.acceptedQuoteRide.grossCents })));
export const moneyOf = (booking: WithMoney) => {
  const balances = balancesOf(booking);
  return {
    state: paymentState({ status: booking.status, choice: booking.paymentChoice, balances, attempt: booking.paymentAttempts[0]?.status, review: booking.paymentReviews.length > 0 }),
    openCents: openTotal(balances),
    paidCents: balances.reduce((sum, item) => sum + item.paidCents, 0),
    balances,
  };
};

const lock = (tx: Tx, bookingId: string) => tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;
const loadMoney = (tx: Tx, id: string) => tx.booking.findUniqueOrThrow({ where: { id }, include: withMoney });

function issueLink(tx: Tx, secret: string, purpose: TokenPurpose, bookingId: string, pickups: Date[]) {
  const last = Math.max(Date.now(), ...pickups.map((at) => at.getTime()));
  return issueToken(tx, secret, { bookingId, purpose, expiresAt: new Date(last + LINK_DAYS * DAY) });
}
export const issuePaymentToken = (tx: Tx, bookingId: string, pickups: Date[]) => issueLink(tx, getEnv().BETTER_AUTH_SECRET, "PAYMENT", bookingId, pickups);

/** İletide kullanılacak bağlantı: geçerli olan yeniden kurulur, yoksa yenisi verilir. */
export async function currentLink(db: Db, secret: string, bookingId: string, purpose: "PAYMENT" | "BOOKING_VIEW"): Promise<string> {
  const active = await db.actionToken.findFirst({ where: { bookingId, purpose, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true } });
  if (active) return active.id;
  const rides = await db.ride.findMany({ where: { bookingId }, select: { pickupAt: true } });
  return db.$transaction((tx) => issueLink(tx, secret, purpose, bookingId, rides.map((ride) => ride.pickupAt)));
}

/** Kişisel ödeme veya başvuru bağlantısı. Borç kapanınca ödeme bağlantısı geri alınır; sonucu yine gösterilir. */
export async function readPaymentToken(db: Pick<Tx, "actionToken">, token: string): Promise<string> {
  const found = await db.actionToken.findUnique({ where: { digest: sha256(token) }, select: { bookingId: true, purpose: true, expiresAt: true, revokedAt: true } });
  if (!found || !["PAYMENT", "BOOKING_VIEW"].includes(found.purpose) || (found.revokedAt && found.purpose !== "PAYMENT")) throw new ApiError(404, "LINK_UNKNOWN");
  if (found.expiresAt <= new Date()) throw new ApiError(410, "LINK_EXPIRED");
  return found.bookingId;
}

/** Ödeme sayfası. Açmak ödeme başlatmaz (EC-29). */
export async function viewPayment(db: Db, token: string) {
  const booking = await db.booking.findUniqueOrThrow({ where: { id: await readPaymentToken(db, token) }, include: { ...withMoney, documents: { where: { type: "INVOICE" }, orderBy: { issuedAt: "asc" } } } });
  const { state, openCents, paidCents, balances } = moneyOf(booking);
  return {
    ref: booking.ref,
    state,
    choice: booking.paymentChoice,
    openCents,
    paidCents,
    email: booking.contactEmail,
    invoices: booking.documents.map(documentView),
    rides: booking.rides.map((ride, index) => {
      const stops = ride.acceptedQuoteRide.stops;
      return { pickupAt: ride.pickupAt.toISOString(), from: stops[0]!.label, to: stops.at(-1)!.label, grossCents: balances[index]!.grossCents, openCents: balances[index]!.openCents };
    }),
  };
}
export type PaymentView = Awaited<ReturnType<typeof viewPayment>>;

/** Sağlayıcıdan dönen tarayıcıya yalnız sonuç verilir; kişi, rota ve bağlantı verilmez. Sağlayıcıya burada sorulmaz. */
export async function attemptStatus(db: Db, id: string) {
  const attempt = await db.paymentAttempt.findUnique({ where: { id }, include: { booking: { select: { ref: true } }, settlement: { select: { id: true } }, reviews: { where: { status: "OPEN" }, select: { id: true } } } });
  if (!attempt) throw new ApiError(404, "NOT_FOUND");
  const state = attempt.settlement ? ("paid" as const) : attempt.reviews.length ? ("review" as const) : ["FAILED", "CANCELED", "EXPIRED"].includes(attempt.status) ? ("failed" as const) : ("checking" as const);
  return { ref: attempt.booking.ref, amountCents: attempt.expectedCents, state, reason: state === "failed" ? attempt.status : null };
}
export type AttemptStatus = Awaited<ReturnType<typeof attemptStatus>>;

/**
 * Açık borcun tamamı için ödeme sayfası. Tutarı sunucu belirler. Aynı anda açık ikinci ödeme üretilmez:
 * süren deneme yeniden kullanılır, sonucu bilinmeyen istek aynı anahtarla sorulur.
 */
export async function startPayment(db: Db, checkout: Checkout, urls: { app: string; webhook: string }, token: string): Promise<string> {
  const bookingId = await readPaymentToken(db, token);
  // Önceki denemenin gerçek durumu kilit dışında okunur; ödenmişse borç burada kapanır.
  const previous = await db.paymentAttempt.findFirst({ where: { bookingId, status: { in: [...unfinished] }, providerPaymentId: { not: null } }, orderBy: { createdAt: "desc" } });
  const current = previous && (await checkout.get(previous.providerPaymentId!));
  if (current) await applyPayment(db, checkout, current);

  const attempt = await db.$transaction(async (tx) => {
    await lock(tx, bookingId);
    const booking = await loadMoney(tx, bookingId);
    const { openCents, state } = moneyOf(booking);
    if (openCents === 0) throw new ApiError(409, state === "paid" ? "ALREADY_PAID" : "NOTHING_DUE");
    // Araçta ödemeye çevrim içi bağlantı verilmez (BR-08).
    if (booking.paymentChoice !== "ONLINE") throw new ApiError(409, "PAY_IN_TAXI");
    if (state === "review") throw new ApiError(409, "PAYMENT_IN_REVIEW");
    const last = booking.paymentAttempts[0];
    if (last && ["PENDING", "UNKNOWN"].includes(last.status) && last.providerPaymentId) throw new ApiError(409, "PAYMENT_PENDING");
    if (last && ["CREATED", "OPEN", "UNKNOWN"].includes(last.status)) {
      const reusable = last.expectedCents === openCents && (last.providerPaymentId ? Boolean(current?.checkoutUrl) : last.createdAt.getTime() > Date.now() - RETRY_MINUTES * MINUTE);
      if (reusable) return { ...last, ref: booking.ref, locale: booking.locale };
      if (!last.providerPaymentId) await tx.paymentAttempt.update({ where: { id: last.id }, data: { status: "FAILED", failureCode: "NOT_CREATED" } });
    }
    const id = crypto.randomUUID();
    const created = await tx.paymentAttempt.create({ data: { id, bookingId, provider: checkout.provider, environment: checkout.environment, idempotencyKey: `payment:${id}`, expectedCents: openCents } });
    return { ...created, ref: booking.ref, locale: booking.locale };
  });
  if (attempt.providerPaymentId && current?.checkoutUrl) return current.checkoutUrl;

  let payment: ProviderPayment;
  try {
    payment = await checkout.create({
      attemptId: attempt.id,
      amountCents: attempt.expectedCents,
      description: `EasyGo Vervoer ${attempt.ref}`,
      redirectUrl: `${urls.app}/betalen/terug?poging=${attempt.id}`,
      webhookUrl: `${urls.webhook}/api/v1/webhooks/mollie`,
      locale: attempt.locale.toLowerCase(),
      idempotencyKey: attempt.idempotencyKey,
    });
  } catch {
    await db.paymentAttempt.updateMany({ where: { id: attempt.id, providerPaymentId: null }, data: { status: "UNKNOWN" } });
    throw new ApiError(503, "CHECKOUT_UNAVAILABLE");
  }
  await db.paymentAttempt.updateMany({ where: { id: attempt.id, providerPaymentId: null }, data: { providerPaymentId: payment.id, status: "OPEN", checkoutExpiresAt: payment.expiresAt } });
  if (!payment.checkoutUrl) {
    await applyPayment(db, checkout, payment);
    throw new ApiError(409, "PAYMENT_PENDING");
  }
  return payment.checkoutUrl;
}

/** Bildirim yalnız kimliği taşır; durum sağlayıcıdan okunur. Tanınmayan kimlik sessizce kapanır. */
export async function receiveNotification(db: Db, checkout: Checkout, providerId: string): Promise<void> {
  const payment = await checkout.get(providerId);
  if (!payment) return;
  const key = { provider: checkout.provider, eventKey: `${payment.id}:${payment.status}` };
  await db.webhookEvent.createMany({ data: [{ ...key, resourceRef: payment.id }], skipDuplicates: true });
  await applyPayment(db, checkout, payment);
  await db.webhookEvent.update({ where: { provider_eventKey: key }, data: { processedAt: new Date(), errorCode: null } });
}

/** Sağlayıcıda doğrulanan durumu işler. Kaç kez çağrılırsa çağrılsın tek tahsilat ve tek satış belgesi oluşur (AC-13). */
export async function applyPayment(db: Db, checkout: Checkout, payment: ProviderPayment): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const byProvider = { provider: checkout.provider, environment: checkout.environment, providerPaymentId: payment.id };
      const found = (await tx.paymentAttempt.findFirst({ where: byProvider })) ?? (payment.attemptId ? await tx.paymentAttempt.findFirst({ where: { id: payment.attemptId, provider: checkout.provider, providerPaymentId: null } }) : null);
      if (!found) {
        if (payment.status === "PAID") await openReview(tx, { kind: "OTHER", sourceKey: `unknown:${payment.id}`, payment });
        return;
      }
      await lock(tx, found.bookingId);
      const attempt = await tx.paymentAttempt.findUniqueOrThrow({ where: { id: found.id }, include: { settlement: { select: { id: true } } } });
      if (attempt.settlement) {
        if (payment.chargedBackCents > 0) await reviewChargeback(tx, { id: attempt.id, bookingId: attempt.bookingId, settlementId: attempt.settlement.id }, payment);
        return;
      }
      await tx.paymentAttempt.update({ where: { id: attempt.id }, data: { providerPaymentId: payment.id, status: payment.status, method: payment.method, checkoutExpiresAt: payment.expiresAt, lastCheckedAt: new Date(), failureCode: null } });
      const booking = await loadMoney(tx, attempt.bookingId);
      if (payment.status !== "PAID") {
        const ended = ["FAILED", "CANCELED", "EXPIRED"].includes(payment.status);
        // Randevu değişmez; müşteriye bir kez hatırlatılır ve gönderim anında borç yeniden denetlenir (EC-20).
        if (ended && moneyOf(booking).openCents > 0) await enqueue(tx, { eventKey: `payment-open:${booking.id}`, type: "payment.open", payload: { bookingId: booking.id }, at: new Date(Date.now() + REMINDER_MINUTES * MINUTE) });
        return;
      }

      const balances = balancesOf(booking);
      const open = openTotal(balances);
      const kind: PaymentReviewKind | undefined =
        payment.environment !== checkout.environment || payment.profileId !== checkout.profileId
          ? "PROFILE_MISMATCH"
          : payment.currency !== "EUR"
            ? "CURRENCY_MISMATCH"
            : payment.amountCents !== attempt.expectedCents
              ? "AMOUNT_MISMATCH"
              : !["CONFIRMED", "COMPLETED"].includes(booking.status)
                ? "LATE_PAYMENT"
                : payment.amountCents > open
                  ? balances.some((item) => item.paidCents > 0)
                    ? "DUPLICATE_PAYMENT"
                    : "LATE_PAYMENT"
                  : undefined;
      if (kind) {
        await openReview(tx, { kind, sourceKey: `${kind}:${attempt.id}`, payment, bookingId: booking.id, attemptId: attempt.id });
        return notifyStaff(tx, booking.id, "payment.review");
      }
      const settlement = await tx.settlement.create({ data: { bookingId: booking.id, paymentAttemptId: attempt.id, method: "ONLINE", amountCents: payment.amountCents, receivedAt: payment.paidAt ?? new Date() } });
      await settle(tx, booking, settlement, allocate(payment.amountCents, balances)!);
      await notifyStaff(tx, booking.id, "payment.received");
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}

/** Pay, satış belgesi ve ileti tahsilatla aynı işlemde yazılır. */
async function settle(tx: Tx, booking: WithMoney, settlement: { id: string; amountCents: number; receivedAt: Date }, parts: { rideId: string; amountCents: number }[]) {
  await tx.allocation.createMany({ data: parts.map((part) => ({ ...part, settlementId: settlement.id, bookingId: booking.id })) });
  const documentId = await issueInvoice(tx, booking, settlement);
  await enqueue(tx, { eventKey: `payment-received:${settlement.id}`, type: "payment.received", payload: { bookingId: booking.id, documentId } });
  if (openTotal(balancesOf(booking)) === settlement.amountCents) await tx.actionToken.updateMany({ where: { bookingId: booking.id, purpose: "PAYMENT", revokedAt: null }, data: { revokedAt: new Date() } });
}

async function openReview(tx: Tx, { kind, sourceKey, payment, bookingId, attemptId }: { kind: PaymentReviewKind; sourceKey: string; payment: ProviderPayment; bookingId?: string; attemptId?: string }) {
  await tx.paymentReview.createMany({ data: [{ kind, sourceKey, bookingId, paymentAttemptId: attemptId, receivedCents: Number.isInteger(payment.amountCents) ? payment.amountCents : null, currency: payment.currency.slice(0, 3), detail: payment.id }], skipDuplicates: true });
}

/** Bildirim gelmese de sonuç öğrenilir. Yeni ödeme dakikada bir, eskisi seyrek sorulur. */
export async function checkPayments(db: Db, getCheckout: () => Checkout, limit = 10): Promise<number> {
  const due = await db.$queryRaw<{ id: string; providerPaymentId: string }[]>`
    SELECT id, provider_payment_id AS "providerPaymentId" FROM payment_attempts
    WHERE status IN ('OPEN', 'PENDING', 'UNKNOWN') AND provider_payment_id IS NOT NULL
      AND coalesce(last_checked_at, created_at) < now() - CASE WHEN created_at > now() - interval '1 hour' THEN interval '1 minute' ELSE interval '15 minutes' END
    ORDER BY coalesce(last_checked_at, created_at) LIMIT ${limit}`;
  if (!due.length) return 0;
  const checkout = getCheckout();
  for (const { id, providerPaymentId } of due) {
    // Bir ödemenin hatası ötekileri ve kuyruğu durdurmaz.
    try {
      const payment = await checkout.get(providerPaymentId);
      if (payment) await applyPayment(db, checkout, payment);
      else await db.paymentAttempt.update({ where: { id }, data: { status: "FAILED", failureCode: "NOT_FOUND", lastCheckedAt: new Date() } });
    } catch (error) {
      console.error("ödeme denetlenemedi:", (error as { code?: string }).code ?? (error as Error).name);
      await db.paymentAttempt.update({ where: { id }, data: { lastCheckedAt: new Date() } });
    }
  }
  return due.length;
}

export interface CashInput {
  method: "CASH" | "POS";
  amountCents: number;
  terminalRef: string | null;
}

/** AC-14, EC-14: yalnız gerçekleşen tahsilat yazılır. Terminal numarası aynı gün ikinci kez kullanılamaz. */
export async function recordSettlement(tx: Tx, actor: StaffActor, rideId: string, { method, amountCents, terminalRef }: CashInput): Promise<string> {
  const ride = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true } });
  if (!ride) throw new ApiError(404, "NOT_FOUND");
  await lock(tx, ride.bookingId);
  const booking = await loadMoney(tx, ride.bookingId);
  const balance = balancesOf(booking).find((item) => item.rideId === rideId)!;
  if (balance.openCents === 0) throw new ApiError(409, balance.paidCents > 0 ? "ALREADY_PAID" : "NOTHING_DUE");
  if (amountCents > balance.openCents) throw new ApiError(422, "AMOUNT_TOO_HIGH", { field: "amountCents", openCents: balance.openCents });
  // Sonucu beklenen çevrim içi ödeme varken ikinci tahsilat alınmaz.
  if (booking.paymentAttempts[0]?.status === "PENDING") throw new ApiError(409, "PAYMENT_PENDING");
  const now = new Date();
  if (method === "POS") {
    const today = toLocal(now.toISOString()).date;
    const same = await tx.settlement.findMany({ where: { method: "POS", terminalRef: { equals: terminalRef!, mode: "insensitive" }, receivedAt: { gt: new Date(now.getTime() - 2 * DAY) } }, select: { receivedAt: true } });
    if (same.some((item) => toLocal(item.receivedAt.toISOString()).date === today)) throw new ApiError(409, "TERMINAL_REF_USED", { field: "terminalRef" });
  }
  const settlement = await tx.settlement.create({ data: { bookingId: booking.id, method, amountCents, terminalRef: method === "POS" ? terminalRef : null, recordedById: actor.id, receivedAt: now } });
  await settle(tx, booking, settlement, [{ rideId, amountCents }]);
  await audit(tx, actor, { action: "payment.recorded", targetType: "booking", targetId: booking.id, after: { method, amountCents } });
  return settlement.id;
}

/** Müşteriye yeni ödeme bağlantısı. Eski bağlantılar geçersiz olur. */
export async function resendPaymentLink(tx: Tx, actor: StaffActor, bookingId: string): Promise<string> {
  await lock(tx, bookingId);
  const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: withMoney });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  if (booking.paymentChoice !== "ONLINE") throw new ApiError(409, "PAY_IN_TAXI");
  if (moneyOf(booking).openCents === 0) throw new ApiError(409, "NOTHING_DUE");
  await tx.actionToken.updateMany({ where: { bookingId, purpose: "PAYMENT", revokedAt: null }, data: { revokedAt: new Date() } });
  const tokenId = await issuePaymentToken(tx, bookingId, booking.rides.map((ride) => ride.pickupAt));
  await enqueue(tx, { eventKey: `payment-link:${tokenId}`, type: "payment.link", payload: { bookingId, paymentTokenId: tokenId } });
  await audit(tx, actor, { action: "payment.link_sent", targetType: "booking", targetId: bookingId });
  return bookingId;
}

/** İnceleme kararı açıklamayla kapanır; para hareketi üretmez. */
export async function resolveReview(tx: Tx, actor: StaffActor, id: string, resolution: string): Promise<string> {
  const { count } = await tx.paymentReview.updateMany({ where: { id, status: "OPEN" }, data: { status: "RESOLVED", resolution, resolvedById: actor.id, resolvedAt: new Date() } });
  if (count === 0) throw (await tx.paymentReview.findUnique({ where: { id }, select: { id: true } })) ? new ApiError(409, "ALREADY_DECIDED") : new ApiError(404, "NOT_FOUND");
  await audit(tx, actor, { action: "payment.review_resolved", targetType: "payment", targetId: id, reason: resolution });
  return id;
}

export const paymentUrl = (appUrl: string, secret: string, tokenId: string) => `${new URL(appUrl).origin}/betalen#${tokenFor(secret, tokenId)}`;
