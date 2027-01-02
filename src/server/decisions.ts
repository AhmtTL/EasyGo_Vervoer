import type { BookingStatus, PaymentChoice, Prisma } from "@/generated/prisma/client";
import type { RejectionReason } from "@/domain/contact";
import { pickupInstant, type TripRide } from "@/domain/trip";
import { assessRides, type Assignment, type DriveBetween } from "@/domain/planning";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import { startsOn } from "@/server/availability";
import { issueViewToken as issueLink, readViewToken } from "@/server/bookings";
import type { Db } from "@/server/db";
import { currentOperation } from "@/server/operations";
import { getEnv } from "@/server/env";
import { closeProposal, notifyStaff } from "@/server/expire-proposals";
import { enqueue } from "@/server/outbox";
import { issuePaymentToken } from "@/server/payments";
import { jobOf, loadPlan, reserve, spanOf, type Reservation } from "@/server/planning";
import { priceRides, quoteRides, storeQuote, type SpecialPrice, type TimedRide } from "@/server/trips";

type Tx = Prisma.TransactionClient;
const MINUTE = 60_000;
const issueViewToken = (tx: Tx, bookingId: string, pickups: Date[]) => issueLink(tx, getEnv().BETTER_AUTH_SECRET, bookingId, pickups);

const decisionDetail = { rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: { include: quoteRides.rides.include } } } } satisfies Prisma.BookingInclude;

/** Kararlar rezervasyon satırında sıraya girer; yalnız geçerli ilk karar işler (EC-07). */
async function lockBooking(tx: Tx, id: string, revision: number | null, allowed: BookingStatus[]) {
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE`;
  const booking = await tx.booking.findUnique({ where: { id }, include: decisionDetail });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  if (!allowed.includes(booking.status)) throw new ApiError(409, "ALREADY_DECIDED");
  if (revision !== null && booking.revision !== revision) throw new ApiError(412, "STALE");
  return booking;
}
type Locked = Awaited<ReturnType<typeof lockBooking>>;

const jobsOf = (booking: Locked) => booking.rides.map((ride) => jobOf(ride.acceptedQuoteRide));

const settleTasks = (tx: Tx, bookingId: string) => tx.notification.updateMany({ where: { bookingId, readAt: null, kind: { in: ["booking.requested", "proposal.declined", "proposal.expired"] } }, data: { readAt: new Date() } });

/** Kaynak kimliğinden atama kaydı. Blok ve atama aynı işlemde yazılır. */
async function assign(tx: Tx, rideId: string, { vehicleId, driverId }: Assignment, actorId: string | null, reason?: string) {
  const [vehicle, driver] = await Promise.all([tx.vehicle.findUniqueOrThrow({ where: { resourceId: vehicleId }, select: { id: true } }), tx.driver.findUniqueOrThrow({ where: { resourceId: driverId }, select: { id: true } })]);
  await tx.rideAssignment.create({ data: { rideId, vehicleId: vehicle.id, driverId: driver.id, assignedById: actorId, reason } });
}

const confirmedBlocks = (rideId: string, { vehicleId, driverId }: Assignment, range: Reservation["ranges"][number], actorId: string) => [vehicleId, driverId].map((resourceId) => ({ resourceId, rideId, type: "CONFIRMED" as const, ...range, createdById: actorId }));

/** AC-06: bütün ritler için yer varsa tek işlemde onay; yoksa hiçbiri değişmez. */
export async function approveBooking(tx: Tx, drive: DriveBetween, actor: StaffActor, id: string, revision: number | null, assignments: Assignment[], sendMail = true): Promise<string> {
  const booking = await lockBooking(tx, id, revision, ["PENDING"]);
  if (booking.rides.some((ride) => ride.pickupAt <= new Date())) throw new ApiError(409, "PICKUP_PASSED");
  const { ranges } = await reserve(tx, drive, jobsOf(booking), assignments, { bookingId: id });
  await tx.block.createMany({ data: booking.rides.flatMap((ride, index) => confirmedBlocks(ride.id, assignments[index]!, ranges[index]!, actor.id)) });
  for (const [index, ride] of booking.rides.entries()) await assign(tx, ride.id, assignments[index]!, actor.id);
  await tx.ride.updateMany({ where: { bookingId: id }, data: { status: "CONFIRMED", revision: { increment: 1 } } });
  await tx.booking.update({ where: { id }, data: { status: "CONFIRMED", acceptedQuoteId: booking.initialQuoteId, decidedById: actor.id, decidedAt: new Date(), revision: { increment: 1 } } });
  await settleTasks(tx, id);
  if (sendMail) await confirmedMailFor(tx, booking, booking.rides.map((ride) => ride.pickupAt));
  await audit(tx, actor, { action: "booking.confirmed", targetType: "booking", targetId: id });
  return id;
}

/** Ödeme bağlantısı yalnız çevrim içi ödemeyi seçen müşteriye ve ancak onaydan sonra verilir (BR-08). */
async function confirmedMailFor(tx: Tx, { id: bookingId, paymentChoice }: { id: string; paymentChoice: PaymentChoice }, pickups: Date[]) {
  const tokenId = await issueViewToken(tx, bookingId, pickups);
  const paymentTokenId = paymentChoice === "ONLINE" ? await issuePaymentToken(tx, bookingId, pickups) : undefined;
  await enqueue(tx, { eventKey: `booking-confirmed:${bookingId}`, type: "booking.confirmed", payload: { bookingId, tokenId, ...(paymentTokenId && { paymentTokenId }) } });
}

export async function rejectBooking(tx: Tx, actor: StaffActor, id: string, revision: number, { reason, note }: { reason: RejectionReason; note: string | null }): Promise<string> {
  const booking = await lockBooking(tx, id, revision, ["PENDING"]);
  await tx.ride.updateMany({ where: { bookingId: id }, data: { status: "NOT_ACCEPTED", revision: { increment: 1 } } });
  await tx.booking.update({ where: { id }, data: { status: "REJECTED", customerReason: reason, internalNote: note ?? booking.internalNote, decidedById: actor.id, decidedAt: new Date(), revision: { increment: 1 } } });
  await settleTasks(tx, id);
  await enqueue(tx, { eventKey: `booking-rejected:${id}`, type: "booking.rejected", payload: { bookingId: id } });
  await audit(tx, actor, { action: "booking.rejected", targetType: "booking", targetId: id, after: { reason }, reason: note ?? undefined });
  return id;
}

export interface ProposalInput {
  rides: (Pick<TripRide, "date" | "time" | "occurrence"> & Assignment)[];
  /** Rit sırasıyla; boşsa tarife geçerlidir. */
  prices: (SpecialPrice | null)[];
  message: string | null;
}

/** Son yanıt anı: yanıt süresi ile hazırlık süresi kalan son andan erken olanı (BR-07, EC-27). */
export function proposalDeadline(now: number, firstPickup: number, replyMinutes: number, noticeMinutes: number): number | undefined {
  const deadline = Math.min(now + replyMinutes * MINUTE, firstPickup - noticeMinutes * MINUTE);
  return deadline > now ? deadline : undefined;
}

/** Aynı yolculuklar, yeni alış saatleri. */
const retimed = (booking: { rides: Locked["rides"] }, pickups: Date[]): TimedRide[] =>
  booking.rides.map(({ acceptedQuoteRide: old }, index) => ({
    kind: (old.breakdown as { kind?: TripRide["kind"] }).kind ?? "OUT",
    passengers: old.passengers,
    metres: old.metres,
    seconds: old.seconds,
    margin: old.trafficMarginMinutes,
    // Varış saati sözü yeni alışla birlikte kayar.
    targetArrivalAt: old.targetArrivalAt && new Date(old.targetArrivalAt.getTime() + pickups[index]!.getTime() - old.pickupAt.getTime()),
    pickupAt: pickups[index]!,
    stops: old.stops.map(({ id: _id, quoteRideId: _ride, ...stop }) => stop),
  }));

/** Bütün ritler için yeni koşullar ve süreli blok. Önceki öneri geçersiz olur. */
export async function proposeAlternative(tx: Tx, drive: DriveBetween, actor: StaffActor, owner: boolean, id: string, revision: number, input: ProposalInput): Promise<string> {
  const booking = await lockBooking(tx, id, revision, ["PENDING", "ALTERNATIVE_PROPOSED"]);
  if (input.rides.length !== booking.rides.length) throw new ApiError(400, "INVALID_INPUT", { field: "rides" });
  const now = new Date();
  const pickups = input.rides.map((ride, index) => {
    const at = pickupInstant(ride);
    if (!at) throw new ApiError(422, "INVALID_INPUT", { field: "time", ride: index });
    return new Date(at);
  });
  const { proposalReplyMinutes, minimumNoticeMinutes } = await currentOperation(tx);
  const deadline = proposalDeadline(now.getTime(), Math.min(...pickups.map(Number)), proposalReplyMinutes, minimumNoticeMinutes);
  if (!deadline) throw new ApiError(409, "NO_REPLY_TIME");

  await closeProposal(tx, id, "SUPERSEDED");
  const jobs = booking.rides.map((ride, index) => jobOf({ ...ride.acceptedQuoteRide, pickupAt: pickups[index]! }));
  const { ranges } = await reserve(tx, drive, jobs, input.rides, { bookingId: id });
  const items = await priceRides(
    tx,
    retimed(booking, pickups),
    { prices: input.prices, actorId: actor.id, owner },
  );
  const quote = await storeQuote(tx, items, { locale: booking.locale, now, expiresAt: new Date(deadline), createdById: actor.id, digest: `proposal:${id}:${now.getTime()}` });
  const expiresAt = new Date(deadline);
  const proposal = await tx.proposal.create({ data: { bookingId: id, quoteId: quote.id, message: input.message, expiresAt, createdById: actor.id } });
  await tx.block.createMany({
    data: booking.rides.flatMap((ride, index) => confirmedBlocks(ride.id, input.rides[index]!, ranges[index]!, actor.id).map((block) => ({ ...block, type: "HOLD" as const, proposalId: proposal.id, expiresAt }))),
  });
  await tx.booking.update({ where: { id }, data: { status: "ALTERNATIVE_PROPOSED", revision: { increment: 1 } } });
  await settleTasks(tx, id);
  const tokenId = await issueViewToken(tx, id, pickups);
  await enqueue(tx, { eventKey: `proposal:${proposal.id}`, type: "booking.proposed", payload: { bookingId: id, proposalId: proposal.id, tokenId } });
  await audit(tx, actor, { action: "proposal.sent", targetType: "booking", targetId: id, after: { pickupAt: pickups.map((at) => at.toISOString()).join(", "), totalCents: quote.totalCents } });
  return id;
}

/** Talep yeniden karar bekler. */
export async function withdrawProposal(tx: Tx, actor: StaffActor, id: string, revision: number): Promise<string> {
  await lockBooking(tx, id, revision, ["ALTERNATIVE_PROPOSED"]);
  await closeProposal(tx, id, "WITHDRAWN");
  await tx.booking.update({ where: { id }, data: { status: "PENDING", revision: { increment: 1 } } });
  await audit(tx, actor, { action: "proposal.withdrawn", targetType: "booking", targetId: id });
  return id;
}

export async function resendProposal(tx: Tx, actor: StaffActor, id: string): Promise<string> {
  const booking = await lockBooking(tx, id, null, ["ALTERNATIVE_PROPOSED"]);
  const proposal = await tx.proposal.findFirst({ where: { bookingId: id, status: "ACTIVE", expiresAt: { gt: new Date() } }, select: { id: true } });
  if (!proposal) throw new ApiError(410, "PROPOSAL_CLOSED");
  const tokenId = await issueViewToken(tx, id, booking.rides.map((ride) => ride.pickupAt));
  await enqueue(tx, { eventKey: `proposal-again:${tokenId}`, type: "booking.proposed", payload: { bookingId: id, proposalId: proposal.id, tokenId } });
  await audit(tx, actor, { action: "proposal.resent", targetType: "booking", targetId: id });
  return id;
}

/**
 * AC-07, EC-25: bağlantıyı açmak karar değildir. Süre, veritabanı saatiyle tek koşullu yazımda denetlenir;
 * tam bitiş anında kabul kapalıdır. Aynı yanıtın tekrarı ikinci onay üretmez.
 */
export async function respondToProposal(db: Db, token: string, proposalId: string, decision: "ACCEPT" | "DECLINE"): Promise<void> {
  await db.$transaction(async (tx) => {
    const id = await readViewToken(tx, token);
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE`;
    const status = decision === "ACCEPT" ? ("ACCEPTED" as const) : ("DECLINED" as const);
    const changed = await tx.$executeRaw`
      UPDATE proposals SET status = ${status}::proposal_status, decided_at = now()
      WHERE id = ${proposalId}::uuid AND booking_id = ${id}::uuid AND status = 'ACTIVE' AND expires_at > now()`;
    if (changed === 0) {
      const earlier = await tx.proposal.findFirst({ where: { id: proposalId, bookingId: id }, select: { status: true } });
      if (earlier?.status === status) return;
      throw new ApiError(410, "PROPOSAL_CLOSED");
    }
    const now = new Date();
    const proposal = await tx.proposal.findUniqueOrThrow({ where: { id: proposalId }, include: { blocks: { where: { active: true }, include: { resource: { select: { type: true } } } }, quote: { include: { rides: { orderBy: { seq: "asc" } } } }, booking: { include: { rides: { orderBy: { seq: "asc" } } } } } });
    if (decision === "DECLINE") {
      await tx.block.updateMany({ where: { proposalId, active: true }, data: { active: false, releasedAt: now } });
      await tx.ride.updateMany({ where: { bookingId: id }, data: { status: "NOT_ACCEPTED", revision: { increment: 1 } } });
      await tx.booking.update({ where: { id }, data: { status: "DECLINED", decidedAt: now, revision: { increment: 1 } } });
      return notifyStaff(tx, id, "proposal.declined");
    }
    await tx.block.updateMany({ where: { proposalId, active: true }, data: { type: "CONFIRMED", expiresAt: null } });
    for (const ride of proposal.booking.rides) {
      const agreed = proposal.quote.rides.find((item) => item.seq === ride.seq)!;
      const held = (type: "VEHICLE" | "DRIVER") => proposal.blocks.find((block) => block.rideId === ride.id && block.resource.type === type)!.resourceId;
      await tx.ride.update({ where: { id: ride.id }, data: { acceptedQuoteRideId: agreed.id, pickupAt: agreed.pickupAt, status: "CONFIRMED", revision: { increment: 1 } } });
      await assign(tx, ride.id, { vehicleId: held("VEHICLE"), driverId: held("DRIVER") }, proposal.createdById);
    }
    await tx.quote.update({ where: { id: proposal.quoteId }, data: { consumedAt: now } });
    await tx.booking.update({ where: { id }, data: { status: "CONFIRMED", acceptedQuoteId: proposal.quoteId, decidedById: proposal.createdById, decidedAt: now, revision: { increment: 1 } } });
    await notifyStaff(tx, id, "proposal.accepted");
    await confirmedMailFor(tx, proposal.booking, proposal.quote.rides.map((ride) => ride.pickupAt));
  });
}

/** Onaylı ritin araç veya şoförü değişir; saat ve fiyat değişmez. */
export async function reassignRide(tx: Tx, drive: DriveBetween, actor: StaffActor, rideId: string, revision: number, next: Assignment): Promise<string> {
  const ride = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true } });
  if (!ride) throw new ApiError(404, "NOT_FOUND");
  const booking = await lockBooking(tx, ride.bookingId, null, ["CONFIRMED"]);
  const current = booking.rides.find((item) => item.id === rideId)!;
  if (current.status !== "CONFIRMED") throw new ApiError(409, "RIDE_STARTED");
  if (current.revision !== revision) throw new ApiError(412, "STALE");
  const { ranges } = await reserve(tx, drive, [jobOf(current.acceptedQuoteRide)], [next], { rideIds: [rideId] });
  const now = new Date();
  await tx.block.updateMany({ where: { rideId, active: true }, data: { active: false, releasedAt: now } });
  await tx.rideAssignment.updateMany({ where: { rideId, endedAt: null }, data: { endedAt: now } });
  await tx.block.createMany({ data: confirmedBlocks(rideId, next, ranges[0]!, actor.id) });
  await assign(tx, rideId, next, actor.id);
  await tx.ride.update({ where: { id: rideId }, data: { revision: { increment: 1 } } });
  const names = await tx.resource.findMany({ where: { id: { in: [next.vehicleId, next.driverId] } }, select: { type: true, vehicle: { select: { name: true } }, driver: { select: { name: true } } } });
  await audit(tx, actor, { action: "ride.reassigned", targetType: "booking", targetId: booking.id, after: { resources: names.map((item) => (item.vehicle ?? item.driver)!.name).join(" + ") } });
  return booking.id;
}

/**
 * Müşteriyle anlaşılan yeni saat. Ücret aynı kalır, iptal koşulu yeni saate göre yeniden dondurulur.
 * Yer yoksa eski saat ve bloklar değişmez.
 */
export async function moveRide(tx: Tx, drive: DriveBetween, actor: StaffActor, rideId: string, revision: number, input: Moment): Promise<string> {
  const found = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  const booking = await lockBooking(tx, found.bookingId, null, ["CONFIRMED"]);
  const ride = booking.rides.find((item) => item.id === rideId)!;
  if (ride.status !== "CONFIRMED") throw new ApiError(409, "RIDE_STARTED");
  if (ride.revision !== revision) throw new ApiError(412, "STALE");
  const at = pickupInstant(input);
  if (!at) throw new ApiError(422, "INVALID_INPUT", { field: "time" });
  const now = new Date();
  const pickupAt = new Date(at);
  if (pickupAt <= now) throw new ApiError(422, "PICKUP_PASSED", { field: "time" });
  const old = ride.acceptedQuoteRide;
  if (pickupAt.getTime() === ride.pickupAt.getTime()) return booking.id;
  const assigned = await tx.rideAssignment.findFirstOrThrow({ where: { rideId, endedAt: null }, select: { vehicle: { select: { resourceId: true } }, driver: { select: { resourceId: true } } } });
  const crew = { vehicleId: assigned.vehicle.resourceId, driverId: assigned.driver.resourceId };
  const { ranges } = await reserve(tx, drive, [jobOf({ ...old, pickupAt })], [crew], { rideIds: [rideId] });
  // Onaylanmış ücret korunur; tarife artık başka tutar verse de müşteri aynı fiyatı öder.
  const items = await priceRides(tx, retimed({ rides: [ride] }, [pickupAt]), { prices: [{ cents: old.grossCents, reason: old.manualReason ?? "Afgesproken prijs bij nieuwe tijd" }], actorId: actor.id, owner: true });
  const quote = await storeQuote(tx, items, { locale: booking.locale, now, expiresAt: pickupAt, createdById: actor.id, digest: `move:${rideId}:${now.getTime()}` });
  await tx.quote.update({ where: { id: quote.id }, data: { consumedAt: now } });
  await tx.block.updateMany({ where: { rideId, active: true }, data: { active: false, releasedAt: now } });
  await tx.block.createMany({ data: confirmedBlocks(rideId, crew, ranges[0]!, actor.id) });
  await tx.ride.update({ where: { id: rideId }, data: { acceptedQuoteRideId: quote.rides[0]!.id, pickupAt, revision: { increment: 1 } } });
  await enqueue(tx, { eventKey: `ride-moved:${quote.id}`, type: "ride.moved", payload: { bookingId: booking.id, rideIds: [rideId] } });
  await audit(tx, actor, { action: "ride.moved", targetType: "booking", targetId: booking.id, before: { pickupAt: ride.pickupAt.toISOString() }, after: { pickupAt: at } });
  return booking.id;
}

type Moment = Pick<TripRide, "date" | "time" | "occurrence">;

/** Seçilen günlerde uygun başlangıçlar; bütün saatler seçilince yeni tutar, koşullar ve kaynaklar. */
export async function proposalOptions(db: Db, drive: DriveBetween, staff: { id: string; owner: boolean }, id: string, input: { rides: Moment[]; prices: (SpecialPrice | null)[] }) {
  const booking = await db.booking.findUnique({ where: { id }, include: decisionDetail });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  if (input.rides.length !== booking.rides.length) throw new ApiError(400, "INVALID_INPUT", { field: "rides" });
  const { proposalReplyMinutes, minimumNoticeMinutes } = await currentOperation(db);
  const earliest = Date.now() + minimumNoticeMinutes * MINUTE;
  const starts = await Promise.all(
    input.rides.map(async ({ date }, index) => {
      const job = jobOf(booking.rides[index]!.acceptedQuoteRide);
      return date ? startsOn(db, drive, date, { from: job.from, to: job.to, passengers: job.passengers, durationMs: job.end - job.start }, { ignoreBookingId: id, earliest: earliest + MINUTE }) : [];
    }),
  );
  const pickups = input.rides.map((ride) => pickupInstant(ride));
  if (!pickups.every((at) => at !== undefined)) return { starts, offer: null };
  const times = pickups.map((at) => new Date(at));
  const deadline = proposalDeadline(Date.now(), Math.min(...times.map(Number)), proposalReplyMinutes, minimumNoticeMinutes);
  const jobs = booking.rides.map((ride, index) => jobOf({ ...ride.acceptedQuoteRide, pickupAt: times[index]! }));
  const [results, items] = await Promise.all([
    loadPlan(db, drive, ...spanOf(jobs), { bookingId: id }).then((plan) => assessRides(plan, jobs)),
    priceRides(db, retimed(booking, times), { prices: input.prices, actorId: staff.id, owner: staff.owner }),
  ]);
  return {
    starts,
    offer: {
      /** null: müşteriye yanıt süresi kalmıyor. */
      replyMinutes: deadline ? Math.floor((deadline - Date.now()) / MINUTE) + 1 : null,
      conflicts: results.flatMap((result, ride) => result.conflicts.map((conflict) => ({ ...conflict, ride }))),
      assignments: results.map((result) => ({ vehicleId: result.vehicle.resourceId, driverId: result.driver.resourceId, vehicle: result.vehicle.name, driver: result.driver.name })),
      rides: items.map(({ pickupAt, pricing }) => ({ pickupAt: pickupAt.toISOString(), grossCents: pricing.grossCents, standardCents: pricing.standardCents ?? pricing.grossCents, freeUntil: pricing.freeUntil.toISOString(), limitCents: pricing.visibleLimitCents })),
      totalCents: items.reduce((sum, item) => sum + item.pricing.grossCents, 0),
    },
  };
}
export type ProposalOptions = Awaited<ReturnType<typeof proposalOptions>>;
