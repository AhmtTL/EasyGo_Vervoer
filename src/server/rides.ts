import type { Prisma } from "@/generated/prisma/client";
import { estimateCosts } from "@/domain/costs";
import { assessRides, type DriveBetween } from "@/domain/planning";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import { issueRideReceipt } from "@/server/documents";
import { currentCosts } from "@/server/operations";
import { enqueue } from "@/server/outbox";
import { jobOf, loadPlan, spanOf } from "@/server/planning";
import { quoteRides } from "@/server/trips";

type Tx = Prisma.TransactionClient;
/** Yolculuk alış saatinden en çok bu kadar önce başlatılabilir. */
const EARLY = 2 * 3_600_000;

async function lockRide(tx: Tx, rideId: string, revision: number) {
  const found = await tx.ride.findUnique({ where: { id: rideId }, select: { bookingId: true } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${found.bookingId}::uuid FOR UPDATE`;
  const booking = await tx.booking.findUniqueOrThrow({ where: { id: found.bookingId }, include: { rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: { include: quoteRides.rides.include }, assignments: { where: { endedAt: null }, include: { vehicle: true, driver: true } } } } } });
  const ride = booking.rides.find((item) => item.id === rideId)!;
  return { booking, ride, stale: ride.revision !== revision };
}

export async function startRide(tx: Tx, actor: StaffActor, rideId: string, revision: number): Promise<string> {
  const { booking, ride, stale } = await lockRide(tx, rideId, revision);
  if (ride.status !== "CONFIRMED") throw new ApiError(409, "RIDE_STATE");
  if (stale) throw new ApiError(412, "STALE");
  if (ride.pickupAt.getTime() - EARLY > Date.now()) throw new ApiError(409, "RIDE_TOO_EARLY");
  await tx.ride.update({ where: { id: rideId }, data: { status: "IN_PROGRESS", startedAt: new Date(), revision: { increment: 1 } } });
  await audit(tx, actor, { action: "ride.started", targetType: "booking", targetId: booking.id });
  return booking.id;
}

/** Tamamlanma anı ritbewijs'i üretir; ödeme durumu değişmez (AC-14). */
export async function completeRide(tx: Tx, drive: DriveBetween, actor: StaffActor, rideId: string, revision: number): Promise<string> {
  const { booking, ride, stale } = await lockRide(tx, rideId, revision);
  if (ride.status !== "IN_PROGRESS") throw new ApiError(409, "RIDE_STATE");
  if (stale) throw new ApiError(412, "STALE");
  const now = new Date();
  await tx.ride.update({ where: { id: rideId }, data: { status: "COMPLETED", completedAt: now, revision: { increment: 1 }, ...(await plannedCosts(tx, drive, ride).catch(() => ({}))) } });
  if (booking.rides.every((item) => item.id === rideId || ["COMPLETED", "CANCELLED"].includes(item.status))) await tx.booking.update({ where: { id: booking.id }, data: { status: "COMPLETED", revision: { increment: 1 } } });
  const documentId = await issueRideReceipt(tx, booking, rideId, now);
  await enqueue(tx, { eventKey: `ride-completed:${rideId}`, type: "ride.completed", payload: { bookingId: booking.id, rideId, documentId } });
  await audit(tx, actor, { action: "ride.completed", targetType: "booking", targetId: booking.id });
  return booking.id;
}

/** Rapor için planlanan boş sürüş ve tahmini gider; rota hizmeti yoksa boş kalır, yolculuk yine tamamlanır. */
async function plannedCosts(tx: Tx, drive: DriveBetween, ride: Awaited<ReturnType<typeof lockRide>>["ride"]) {
  const [assigned] = ride.assignments;
  if (!assigned) return {};
  const agreed = ride.acceptedQuoteRide;
  const jobs = [jobOf(agreed)];
  const [result] = await assessRides(await loadPlan(tx, drive, ...spanOf(jobs), { rideIds: [ride.id] }), jobs, [{ vehicleId: assigned.vehicle.resourceId, driverId: assigned.driver.resourceId }]);
  const { approach, onward, next } = result!.vehicle;
  if (!approach || !onward) return {};
  const back = next ? { metres: 0, seconds: 0 } : onward;
  const rates = await currentCosts(tx);
  const setting = await tx.costSetting.findUnique({ where: { version: rates.version }, select: { id: true } });
  const costs = estimateCosts(rates, { emptyBeforeMetres: approach.metres, loadedMetres: agreed.metres, emptyAfterMetres: back.metres, totalSeconds: approach.seconds + agreed.seconds + back.seconds, grossCents: agreed.grossCents, vatBps: agreed.vatBps });
  return { approachMetres: approach.metres, approachSeconds: approach.seconds, returnMetres: back.metres, returnSeconds: back.seconds, estimatedCostCents: costs.known ? costs.totalCents : null, costSettingId: setting?.id ?? null };
}
