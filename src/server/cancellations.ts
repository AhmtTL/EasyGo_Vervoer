import type { CancellationInitiator, Prisma, RideIncidentKind } from "@/generated/prisma/client";
import { decisionLimit, isFreeCancellation, refundDue, refundState, refundTaken } from "@/domain/cancellation";
import type { DocumentStore } from "@/integrations/documents";
import { ApiError } from "@/server/api-error";
import { audit, type Actor, type StaffActor } from "@/server/audit";
import type { Db } from "@/server/db";
import { notifyStaff } from "@/server/expire-proposals";
import { enqueue } from "@/server/outbox";
import { balancesOf, withMoney } from "@/server/payments";
import { requestRefund } from "@/server/refunds";

type Tx = Prisma.TransactionClient;
const GUEST: Actor = { id: null, label: "Klant" };

async function lockBooking(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.booking.findUniqueOrThrow({ where: { id }, include: withMoney });
}
type Locked = Awaited<ReturnType<typeof lockBooking>>;

const freeze = (ride: Locked["rides"][number]) => ride.acceptedQuoteRide;
/** Ücretsiz süre, politika ve alış saati tekliften gelir; sonraki ayarlar bu riti etkilemez. */
export const isFree = (terms: { freeUntil: Date; visibleLimitCents: number }, at: Date) => terms.visibleLimitCents === 0 || isFreeCancellation(terms, at);

/** İptalden sonra rezervasyonun durumu ve kalan borcu. Blok bırakılır, atama kapanır. */
async function closeRide(tx: Tx, booking: Locked, rideId: string) {
  const now = new Date();
  await tx.block.updateMany({ where: { rideId, active: true }, data: { active: false, releasedAt: now } });
  await tx.rideAssignment.updateMany({ where: { rideId, endedAt: null }, data: { endedAt: now } });
  await tx.ride.update({ where: { id: rideId }, data: { status: "CANCELLED", revision: { increment: 1 } } });
  booking.rides = booking.rides.map((ride) => (ride.id === rideId ? { ...ride, status: "CANCELLED" } : ride));
  const states = booking.rides.map((ride) => ride.status);
  const status = states.every((state) => state === "CANCELLED") ? ("CANCELLED" as const) : states.every((state) => state === "CANCELLED" || state === "COMPLETED") ? ("COMPLETED" as const) : booking.status;
  await tx.booking.update({ where: { id: booking.id }, data: { status, revision: { increment: 1 } } });
  // Kalan yolculuğun borcu aynı bağlantıdan, güncel tutarla ödenir.
  if (balancesOf(booking).every((item) => item.openCents === 0)) await tx.actionToken.updateMany({ where: { bookingId: booking.id, purpose: "PAYMENT", revokedAt: null }, data: { revokedAt: now } });
}

interface CancelInput {
  rideIds: string[];
  initiator: CancellationInitiator;
  /** Bildirimin sunucuya ulaştığı an; yöneticinin okuduğu an değildir (EC-15). */
  receivedAt: Date;
  reason: string | null;
  /** Müşteriye gösterilen koşul. Onay sırasında süre dolduysa yeniden sorulur. */
  free?: boolean;
  actor?: StaffActor;
}

/** AC-15–17: seçilen her yolculuk tek başına değerlendirilir. Yinelenen istek ilk sonucu değiştirmez. */
export async function cancelRides(tx: Tx, bookingId: string, { rideIds, initiator, receivedAt, reason, free, actor }: CancelInput): Promise<string> {
  const booking = await lockBooking(tx, bookingId);
  const chosen = rideIds.map((id) => booking.rides.find((ride) => ride.id === id));
  if (!chosen.length || chosen.some((ride) => !ride)) throw new ApiError(404, "NOT_FOUND");
  const rides = chosen.filter((ride) => ride!.status !== "CANCELLED") as Locked["rides"];
  if (!rides.length) return bookingId;
  // Başlayan veya alış saati geçen yolculukta ceza kuralı kendiliğinden işlemez (EC-30).
  if (rides.some((ride) => ride.status !== "CONFIRMED" || (!actor && ride.pickupAt <= receivedAt))) throw new ApiError(409, "RIDE_STARTED");
  if (free !== undefined && free !== rides.every((ride) => isFree(freeze(ride), receivedAt))) throw new ApiError(409, "TERMS_MOVED");
  const balances = balancesOf(booking);
  for (const ride of rides) {
    const noFee = initiator === "COMPANY" || isFree(freeze(ride), receivedAt);
    const cancellation = await tx.cancellation.create({ data: { rideId: ride.id, initiator, receivedAt, customerReason: reason, recordedById: actor?.id, decisionStatus: noFee ? "FREE" : "REVIEW", feeCents: noFee ? 0 : null, decidedAt: noFee ? new Date() : null } });
    await closeRide(tx, booking, ride.id);
    const { paidCents } = balances.find((item) => item.rideId === ride.id)!;
    if (noFee) await requestRefund(tx, { rideId: ride.id, cancellationId: cancellation.id, cents: paidCents, reason: initiator === "COMPANY" ? "COMPANY_CANCELLED" : "FREE_CANCELLATION", requestedById: actor?.id ?? null });
  }
  const ids = rides.map((ride) => ride.id);
  await notifyStaff(tx, bookingId, "ride.cancelled");
  const payload = { bookingId, rideIds: ids };
  await enqueue(tx, { eventKey: `ride-cancelled:${ids[0]}`, type: "ride.cancelled", payload });
  if (!actor) await enqueue(tx, { eventKey: `ride-cancelled-office:${ids[0]}`, type: "ride.cancelled_office", payload });
  await audit(tx, actor ?? GUEST, { action: initiator === "COMPANY" ? "ride.cancelled_by_us" : "ride.cancelled", targetType: "booking", targetId: bookingId, reason: reason ?? undefined });
  return bookingId;
}

/** Yönetici tek yolculuğu iptal eder: işletme adına veya telefonla bildiren müşteri adına. */
export async function cancelByStaff(tx: Tx, actor: StaffActor, rideId: string, revision: number, input: { initiator: CancellationInitiator; receivedAt: string | null; reason: string }): Promise<string> {
  const ride = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true, revision: true, status: true, booking: { select: { decidedAt: true } } } });
  if (!ride) throw new ApiError(404, "NOT_FOUND");
  if (ride.status !== "CONFIRMED") throw new ApiError(409, "RIDE_STATE");
  if (ride.revision !== revision) throw new ApiError(412, "STALE");
  const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date();
  if (receivedAt > new Date(Date.now() + 60_000) || (ride.booking.decidedAt && receivedAt < ride.booking.decidedAt)) throw new ApiError(422, "INVALID_INPUT", { field: "receivedAt" });
  return cancelRides(tx, ride.bookingId, { rideIds: [rideId], initiator: input.initiator, receivedAt, reason: input.reason, actor });
}

const detail = {
  recordedBy: { select: { name: true } },
  reviewer: { select: { name: true } },
  refunds: { orderBy: { createdAt: "asc" } },
  disputes: { orderBy: { createdAt: "asc" }, include: { resolvedBy: { select: { name: true } } } },
  evidence: { orderBy: { createdAt: "asc" }, include: { file: { select: { originalName: true, uploadedBy: { select: { name: true } } } } } },
  ride: { include: { allocations: { select: { amountCents: true } }, acceptedQuoteRide: { include: { stops: { orderBy: { seq: "asc" } } } }, booking: { select: { id: true, ref: true, contactName: true, contactEmail: true, contactPhone: true } } } },
} satisfies Prisma.CancellationInclude;
type Detailed = Prisma.CancellationGetPayload<{ include: typeof detail }>;

const paidFor = (item: Detailed) => item.ride.allocations.reduce((sum, part) => sum + part.amountCents, 0);
function summary(item: Detailed) {
  const paidCents = paidFor(item);
  const { stops, grossCents, rateBps, capCents, tierIndex, visibleLimitCents, freeUntil } = item.ride.acceptedQuoteRide;
  const decided = item.decisionStatus !== "REVIEW";
  return {
    id: item.id,
    revision: item.revision,
    bookingId: item.ride.booking.id,
    ref: item.ride.booking.ref,
    from: stops[0]!.label,
    to: stops.at(-1)!.label,
    initiator: item.initiator,
    decision: item.decisionStatus,
    receivedAt: item.receivedAt.toISOString(),
    pickupAt: item.ride.pickupAt.toISOString(),
    freeUntil: freeUntil.toISOString(),
    grossCents,
    rateBps,
    rateCents: Math.floor((grossCents * rateBps) / 10_000),
    capCents,
    tierIndex,
    limitCents: visibleLimitCents,
    paidCents,
    netLossCents: item.netLossCents,
    feeCents: item.feeCents,
    reason: item.reason,
    decidedAt: item.decidedAt?.toISOString() ?? null,
    dueCents: decided ? refundDue(paidCents, item.feeCents ?? 0) : null,
    refund: refundState({ decided, paidCents, feeCents: item.feeCents ?? 0, refunds: item.refunds }),
  };
}

/** İnceleme bekleyen iptaller ve açık itirazlar; en eskisi önce. */
export async function listReviewable(db: Db) {
  const [waiting, disputes, incidents] = await Promise.all([
    db.cancellation.findMany({ where: { decisionStatus: "REVIEW" }, orderBy: { receivedAt: "asc" }, take: 200, include: detail }),
    db.cancellationDispute.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 200, include: { cancellation: { include: detail } } }),
    db.rideIncident.findMany({ where: { resolvedAt: null }, orderBy: { createdAt: "asc" }, take: 200, include: { ride: { select: { booking: { select: { ref: true } } } } } }),
  ]);
  return {
    waiting: waiting.map(summary),
    disputes: disputes.map((item) => ({ id: item.id, createdAt: item.createdAt.toISOString(), cancellation: summary(item.cancellation) })),
    incidents: incidents.map((item) => ({ id: item.id, kind: item.kind, occurredAt: item.occurredAt.toISOString(), ref: item.ride.booking.ref })),
  };
}
export type Reviewable = Awaited<ReturnType<typeof listReviewable>>;
export type CancellationRow = Reviewable["waiting"][number];

export async function getCancellation(db: Db, id: string) {
  const item = await db.cancellation.findUnique({ where: { id }, include: detail });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  // EC-24: boşalan saate sonradan alınan iş zararı azaltır.
  const { pickupAt, acceptedQuoteRide } = item.ride;
  const replaced = await db.ride.findMany({
    where: { id: { not: item.rideId }, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] }, booking: { decidedAt: { gt: item.receivedAt } }, pickupAt: { gt: new Date(pickupAt.getTime() - 4 * 3_600_000), lt: new Date(pickupAt.getTime() + acceptedQuoteRide.seconds * 1000) } },
    take: 5,
    select: { pickupAt: true, acceptedQuoteRide: { select: { grossCents: true, seconds: true } }, booking: { select: { id: true, ref: true } } },
  });
  return {
    ...summary(item),
    customer: { name: item.ride.booking.contactName, email: item.ride.booking.contactEmail, phone: item.ride.booking.contactPhone },
    customerReason: item.customerReason,
    recordedBy: item.recordedBy?.name ?? null,
    reviewer: item.reviewer?.name ?? null,
    evidence: item.evidence.map(({ id: key, note, createdAt, file }) => ({ id: key, name: file.originalName ?? "", note, by: file.uploadedBy?.name ?? "–", createdAt: createdAt.toISOString() })),
    disputes: item.disputes.map((entry) => ({ id: entry.id, status: entry.status, message: entry.message, resolution: entry.resolution, resolvedBy: entry.resolvedBy?.name ?? null, createdAt: entry.createdAt.toISOString() })),
    replacements: replaced.filter((ride) => ride.pickupAt.getTime() + ride.acceptedQuoteRide.seconds * 1000 > pickupAt.getTime()).map((ride) => ({ bookingId: ride.booking.id, ref: ride.booking.ref, pickupAt: ride.pickupAt.toISOString(), grossCents: ride.acceptedQuoteRide.grossCents })),
  };
}
export type CancellationDetail = Awaited<ReturnType<typeof getCancellation>>;

async function lockCancellation(tx: Tx, id: string) {
  const found = await tx.cancellation.findUnique({ where: { id }, select: { ride: { select: { bookingId: true } } } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${found.ride.bookingId}::uuid FOR UPDATE`;
  return tx.cancellation.findUniqueOrThrow({ where: { id }, include: detail });
}

const MAX_EVIDENCE = 5 * 1024 * 1024;
const kinds = [
  { type: "application/pdf", extension: "pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  { type: "image/jpeg", extension: "jpg", magic: [0xff, 0xd8, 0xff] },
  { type: "image/png", extension: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
];

/** Dosya türü içeriğinden anlaşılır. netLossCents bütün kanıtların gösterdiği toplam net zarardır. */
export async function addEvidence(tx: Tx, store: DocumentStore, actor: StaffActor, id: string, input: { name: string; content: string; note: string | null; netLossCents: number }): Promise<string> {
  const item = await lockCancellation(tx, id);
  if (item.decisionStatus !== "REVIEW") throw new ApiError(409, "ALREADY_DECIDED");
  const content = Buffer.from(input.content, "base64");
  const kind = kinds.find(({ magic }) => magic.every((byte, index) => content[index] === byte));
  if (!kind || content.length > MAX_EVIDENCE) throw new ApiError(422, "FILE_INVALID", { field: "content" });
  const file = await store.put(`evidence/${crypto.randomUUID()}.${kind.extension}`, content);
  const saved = await tx.privateFile.create({ data: { ...file, contentType: kind.type, originalName: input.name, uploadedById: actor.id } });
  await tx.cancellationEvidence.create({ data: { cancellationId: id, fileId: saved.id, note: input.note } });
  await tx.cancellation.update({ where: { id }, data: { netLossCents: input.netLossCents, revision: { increment: 1 } } });
  await audit(tx, actor, { action: "cancellation.evidence_added", targetType: "booking", targetId: item.ride.booking.id, after: { amountCents: input.netLossCents } });
  return id;
}

export async function openEvidence(db: Db, store: DocumentStore, id: string) {
  const found = await db.cancellationEvidence.findUnique({ where: { id }, include: { file: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  return { type: found.file.contentType, extension: found.file.storageKey.split(".").at(-1)!, content: await store.get(found.file.storageKey) };
}

/** Kesinti; görünen sınırı ve kanıtlanan net zararı geçemez. Kanıt yoksa kesinti yoktur (BR-10). */
export async function decideCancellation(tx: Tx, actor: StaffActor, id: string, revision: number, { feeCents, reason }: { feeCents: number; reason: string | null }): Promise<string> {
  const item = await lockCancellation(tx, id);
  if (item.decisionStatus !== "REVIEW") throw new ApiError(409, "ALREADY_DECIDED");
  if (item.revision !== revision) throw new ApiError(412, "STALE");
  const netLossCents = item.evidence.length ? item.netLossCents : null;
  const allowedCents = decisionLimit(item.ride.acceptedQuoteRide.visibleLimitCents, netLossCents);
  if (feeCents > allowedCents) throw new ApiError(422, "CAP_EXCEEDED", { field: "feeCents", allowedCents });
  if (feeCents > 0 && !reason) throw new ApiError(422, "INVALID_INPUT", { field: "reason" });
  await tx.cancellation.update({ where: { id }, data: { decisionStatus: feeCents > 0 ? "CHARGED" : "WAIVED", netLossCents, allowedCents: netLossCents === null ? null : allowedCents, feeCents, reason, reviewerId: actor.id, decidedAt: new Date(), revision: { increment: 1 } } });
  await requestRefund(tx, { rideId: item.rideId, cancellationId: id, cents: refundDue(paidFor(item), feeCents, refundTaken(item.refunds)), reason: "CANCELLATION_DECISION", requestedById: actor.id });
  await enqueue(tx, { eventKey: `cancellation-decided:${id}`, type: "cancellation.decided", payload: { bookingId: item.ride.booking.id, rideIds: [item.rideId] } });
  await audit(tx, actor, { action: feeCents > 0 ? "cancellation.charged" : "cancellation.waived", targetType: "booking", targetId: item.ride.booking.id, after: { amountCents: feeCents }, reason: reason ?? undefined });
  return id;
}

/** Yalnız kesinti yapılan karara ve bir kez itiraz edilir. */
export async function openDispute(tx: Tx, bookingId: string, rideId: string, message: string): Promise<string> {
  const found = await tx.cancellation.findFirst({ where: { rideId, ride: { bookingId } }, select: { id: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  const item = await lockCancellation(tx, found.id);
  if (item.decisionStatus !== "CHARGED" || item.disputes.length) throw new ApiError(409, item.disputes.length ? "DISPUTE_EXISTS" : "NO_DISPUTE");
  const dispute = await tx.cancellationDispute.create({ data: { cancellationId: item.id, message } });
  await notifyStaff(tx, bookingId, "cancellation.disputed");
  const payload = { bookingId, rideIds: [rideId] };
  await enqueue(tx, { eventKey: `dispute-received:${dispute.id}`, type: "dispute.received", payload });
  await enqueue(tx, { eventKey: `dispute-office:${dispute.id}`, type: "dispute.received_office", payload });
  return bookingId;
}

/** İtiraz haklıysa kesinti düşer ve fark ayrıca iade edilir; ilk iade değişmez. */
export async function resolveDispute(tx: Tx, actor: StaffActor, id: string, { feeCents, resolution }: { feeCents: number; resolution: string }): Promise<string> {
  const found = await tx.cancellationDispute.findUnique({ where: { id }, select: { cancellationId: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  const item = await lockCancellation(tx, found.cancellationId);
  if (item.disputes.find((entry) => entry.id === id)!.status !== "OPEN") throw new ApiError(409, "ALREADY_DECIDED");
  const current = item.feeCents ?? 0;
  if (feeCents > current) throw new ApiError(422, "CAP_EXCEEDED", { field: "feeCents", allowedCents: current });
  const lower = feeCents < current;
  await tx.cancellationDispute.update({ where: { id }, data: { status: lower ? "UPHELD" : "REJECTED", resolution, resolvedById: actor.id, resolvedAt: new Date() } });
  if (lower) {
    await tx.cancellation.update({ where: { id: item.id }, data: { feeCents, decisionStatus: feeCents > 0 ? "CHARGED" : "WAIVED", revision: { increment: 1 } } });
    await requestRefund(tx, { rideId: item.rideId, cancellationId: item.id, cents: refundDue(paidFor(item), feeCents, refundTaken(item.refunds)), reason: "DISPUTE_UPHELD", requestedById: actor.id });
  }
  await enqueue(tx, { eventKey: `dispute-resolved:${id}`, type: "dispute.resolved", payload: { bookingId: item.ride.booking.id, rideIds: [item.rideId] } });
  await audit(tx, actor, { action: "dispute.resolved", targetType: "booking", targetId: item.ride.booking.id, before: { amountCents: current }, after: { amountCents: feeCents }, reason: resolution });
  return item.id;
}

/** EC-30: müşteri gelmedi veya yolculuk yarıda kaldı. Geç iptal kuralı işlemez; para kararı elle verilir. */
export async function reportIncident(tx: Tx, actor: StaffActor, rideId: string, revision: number, { kind, reason }: { kind: RideIncidentKind; reason: string }, complete: () => Promise<unknown>): Promise<string> {
  const found = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  const booking = await lockBooking(tx, found.bookingId);
  const ride = booking.rides.find((item) => item.id === rideId)!;
  if (ride.status !== (kind === "NO_SHOW" ? "CONFIRMED" : "IN_PROGRESS")) throw new ApiError(409, "RIDE_STATE");
  if (ride.revision !== revision) throw new ApiError(412, "STALE");
  if (kind === "NO_SHOW" && ride.pickupAt > new Date()) throw new ApiError(409, "PICKUP_AHEAD");
  const incident = await tx.rideIncident.create({ data: { rideId, kind, occurredAt: new Date(), reason, reportedById: actor.id } });
  if (kind === "NO_SHOW") await closeRide(tx, booking, rideId);
  else await complete();
  await notifyStaff(tx, booking.id, "ride.incident");
  await audit(tx, actor, { action: kind === "NO_SHOW" ? "ride.no_show" : "ride.terminated", targetType: "booking", targetId: booking.id, reason });
  return incident.id;
}

const incidentDetail = { ride: { include: { allocations: { select: { amountCents: true, refunds: { select: { status: true, amountCents: true } } } }, acceptedQuoteRide: { include: { stops: { orderBy: { seq: "asc" } } } }, booking: { select: { id: true, ref: true, contactName: true, contactPhone: true } } } }, reportedBy: { select: { name: true } }, resolvedBy: { select: { name: true } } } satisfies Prisma.RideIncidentInclude;

export async function getIncident(db: Db, id: string) {
  const item = await db.rideIncident.findUnique({ where: { id }, include: incidentDetail });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  const { ride } = item;
  const { stops, grossCents } = ride.acceptedQuoteRide;
  const paidCents = ride.allocations.reduce((sum, part) => sum + part.amountCents, 0);
  return {
    id,
    kind: item.kind,
    occurredAt: item.occurredAt.toISOString(),
    reason: item.reason,
    reportedBy: item.reportedBy?.name ?? "–",
    resolution: item.resolution,
    resolvedBy: item.resolvedBy?.name ?? null,
    bookingId: ride.booking.id,
    ref: ride.booking.ref,
    customer: { name: ride.booking.contactName, phone: ride.booking.contactPhone },
    from: stops[0]!.label,
    to: stops.at(-1)!.label,
    pickupAt: ride.pickupAt.toISOString(),
    grossCents,
    paidCents,
    refundableCents: paidCents - refundTaken(ride.allocations.flatMap((part) => part.refunds)),
  };
}
export type IncidentDetail = Awaited<ReturnType<typeof getIncident>>;

export async function resolveIncident(tx: Tx, actor: StaffActor, id: string, { refundCents, resolution }: { refundCents: number; resolution: string }): Promise<string> {
  const found = await tx.rideIncident.findUnique({ where: { id }, select: { rideId: true, ride: { select: { bookingId: true } } } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  await lockBooking(tx, found.ride.bookingId);
  const item = await tx.rideIncident.findUniqueOrThrow({ where: { id }, include: incidentDetail });
  if (item.resolvedAt) throw new ApiError(409, "ALREADY_DECIDED");
  const available = item.ride.allocations.reduce((sum, part) => sum + part.amountCents - refundTaken(part.refunds), 0);
  if (refundCents > available) throw new ApiError(422, "CAP_EXCEEDED", { field: "refundCents", allowedCents: available });
  await tx.rideIncident.update({ where: { id }, data: { resolvedAt: new Date(), resolvedById: actor.id, resolution } });
  if (refundCents > 0) await requestRefund(tx, { rideId: item.rideId, cancellationId: null, cents: refundCents, reason: "INCIDENT", requestedById: actor.id });
  await audit(tx, actor, { action: "ride.incident_resolved", targetType: "booking", targetId: found.ride.bookingId, after: { amountCents: refundCents }, reason: resolution });
  return id;
}

const refundRow = { requestedBy: { select: { name: true } }, documents: { select: { id: true, number: true } }, allocation: { select: { amountCents: true, bookingId: true, settlement: { select: { method: true, booking: { select: { ref: true, contactName: true } } } }, refunds: { select: { id: true, status: true, amountCents: true, createdAt: true } } } } } satisfies Prisma.RefundInclude;
type RefundRecord = Prisma.RefundGetPayload<{ include: typeof refundRow }>;

const toRow = (item: RefundRecord) => {
  // Yerine yenisi açılan başarısız iade artık iş beklemez.
  const replaced = (item.status === "FAILED" || item.status === "CANCELED") && item.allocation.refunds.some((other) => other.createdAt > item.createdAt && other.amountCents === item.amountCents);
  return {
    id: item.id,
    bookingId: item.allocation.bookingId,
    cancellationId: item.cancellationId,
    ref: item.allocation.settlement.booking.ref,
    customer: item.allocation.settlement.booking.contactName,
    channel: item.channel,
    amountCents: item.amountCents,
    status: item.status,
    state: item.status === "SUCCEEDED" ? (item.amountCents < item.allocation.amountCents ? ("partial" as const) : ("full" as const)) : item.status === "REQUESTED" ? ("requested" as const) : item.status === "PENDING" ? ("pending" as const) : item.status === "REVIEW" ? ("manual" as const) : ("failed" as const),
    action: !replaced && (["FAILED", "CANCELED", "REVIEW"].includes(item.status) || (item.channel === "BANK" && item.status === "REQUESTED")),
    replaced,
    failureCode: item.failureCode,
    providerRefundId: item.providerRefundId,
    evidenceNote: item.evidenceNote,
    requestedBy: item.requestedBy?.name ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: (item.settledAt ?? item.updatedAt).toISOString(),
    document: item.documents[0] ?? null,
  };
};
export type RefundRow = ReturnType<typeof toRow>;

export async function listRefunds(db: Db, { page, size }: { page: number; size: number }) {
  const [total, rows] = await Promise.all([db.refund.count(), db.refund.findMany({ orderBy: [{ settledAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }], skip: (page - 1) * size, take: size, include: refundRow })]);
  return { total, rows: rows.map(toRow) };
}

export async function getRefund(db: Db, id: string) {
  const item = await db.refund.findUnique({ where: { id }, include: refundRow });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  return toRow(item);
}

/** Rezervasyon ekranları için: her iptal edilmiş yolculuğun sonucu. */
export async function cancellationsOf(db: Pick<Tx, "cancellation">, bookingId: string) {
  const items = await db.cancellation.findMany({ where: { ride: { bookingId } }, include: detail });
  return new Map(items.map((item) => [item.rideId, { ...summary(item), dispute: item.disputes[0] ? { status: item.disputes[0].status, resolution: item.disputes[0].resolution } : null }]));
}
