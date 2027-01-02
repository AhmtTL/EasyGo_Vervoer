import type { Prisma } from "@/generated/prisma/client";
import { addDays, toLocal } from "@/domain/local-time";
import { assessRides, openSpans, type Assignment, type Busy, type Conflict, type Drive, type DriveBetween, type HoursException, type Job, type Place, type Plan, type PlannedResource, type RideAssessment, type WorkHours } from "@/domain/planning";
import type { Router } from "@/integrations/routing";
import { ApiError } from "@/server/api-error";
import { lockResource } from "@/server/resources";

type Tx = Prisma.TransactionClient;
type Reader = Pick<Tx, "resource" | "workWindow" | "dayException" | "operationSetting">;

const LIMIT = 5_000;
const known = new Map<string, Promise<Drive | null>>();

/** Aynı iki nokta arasındaki sürüş süreç içinde saklanır; onay işlemi rota hizmetini yeniden beklemez. */
export function driveBetween(route: Router): DriveBetween {
  return (from, to) => {
    if (from.latitude === to.latitude && from.longitude === to.longitude) return Promise.resolve({ metres: 0, seconds: 0 });
    const key = [from, to].map((place) => `${place.latitude},${place.longitude},${place.settlementCode}`).join(";");
    const found = known.get(key);
    if (found) return found;
    const pending = route([from, to])
      .then((way) => way ?? null)
      .catch((error: Error) => {
        known.delete(key);
        console.error("rota hizmeti yanıt vermedi:", error.name);
        throw new ApiError(503, "ROUTE_UNAVAILABLE");
      });
    if (known.size >= LIMIT) known.clear();
    known.set(key, pending);
    return pending;
  };
}

type Decimalish = { toNumber(): number };
export const placeOf = (stop: { latitude: Decimalish; longitude: Decimalish; settlementCode: string | null }): Place => ({ latitude: stop.latitude.toNumber(), longitude: stop.longitude.toNumber(), settlementCode: stop.settlementCode });
const dateOf = (value: Date) => value.toISOString().slice(0, 10);

export async function workRules(db: Pick<Tx, "workWindow" | "dayException">, from: string, to: string): Promise<{ windows: WorkHours[]; exceptions: HoursException[] }> {
  const [first, last] = [new Date(from), new Date(to)];
  const [windows, exceptions] = await Promise.all([
    db.workWindow.findMany({ where: { validFrom: { lte: last }, OR: [{ validUntil: null }, { validUntil: { gte: first } }] } }),
    db.dayException.findMany({ where: { dateFrom: { lte: last }, dateTo: { gte: first } } }),
  ]);
  return {
    windows: windows.map((item) => ({ ...item, validFrom: dateOf(item.validFrom), validUntil: item.validUntil && dateOf(item.validUntil) })),
    exceptions: exceptions.map((item) => ({ ...item, dateFrom: dateOf(item.dateFrom), dateTo: dateOf(item.dateTo) })),
  };
}

const DAY = 24 * 3_600_000;

/** Verilen anların çevresindeki vardiya, kapanış ve işler. ignoreBookingId: kendi eski süreli tutması engel sayılmaz. */
export async function loadPlan(db: Reader, drive: DriveBetween, from: number, to: number, ignore: { bookingId?: string; rideIds?: string[] } = {}): Promise<Plan> {
  const [start, end] = [new Date(from - DAY), new Date(to + DAY)];
  const [first, last] = [toLocal(start.toISOString()).date, addDays(toLocal(end.toISOString()).date, 1)];
  const [resources, { windows, exceptions }, operation] = await Promise.all([
    db.resource.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        vehicle: { include: { baseArea: { select: { settlements: { take: 1, select: { settlementCode: true } } } } } },
        driver: true,
        blocks: {
          where: { active: true, startsAt: { lt: end }, endsAt: { gt: start } },
          orderBy: { startsAt: "asc" },
          include: { ride: { select: { id: true, bookingId: true, booking: { select: { ref: true } }, acceptedQuoteRide: { select: { stops: { orderBy: { seq: "asc" }, select: { latitude: true, longitude: true, settlementCode: true } } } } } } },
        },
      },
    }),
    workRules(db, first, last),
    db.operationSetting.findFirstOrThrow({ orderBy: { version: "desc" }, select: { bufferMinutes: true } }),
  ]);
  const planned = resources.flatMap(({ id, type, vehicle, driver, blocks }): PlannedResource[] => {
    const record = vehicle ?? driver;
    if (!record) return [];
    const base = vehicle?.baseLatitude && vehicle.baseLongitude ? { latitude: vehicle.baseLatitude.toNumber(), longitude: vehicle.baseLongitude.toNumber(), settlementCode: vehicle.baseArea?.settlements[0]?.settlementCode ?? null } : null;
    return [
      {
        id,
        type,
        name: record.name,
        active: vehicle ? vehicle.status === "ACTIVE" : driver!.active,
        capacity: vehicle?.passengerCapacity ?? null,
        base,
        open: openSpans(id, first, last, windows, exceptions),
        busy: blocks
          .filter(({ ride }) => !ride || (ride.bookingId !== ignore.bookingId && !ignore.rideIds?.includes(ride.id)))
          .map(({ type: kind, startsAt, endsAt, ride }): Busy => {
            const stops = ride?.acceptedQuoteRide.stops;
            return {
              kind: kind === "CONFIRMED" ? "RIDE" : kind,
              start: startsAt.getTime(),
              end: endsAt.getTime(),
              ref: ride?.booking.ref ?? null,
              bookingId: ride?.bookingId ?? null,
              from: stops?.[0] && placeOf(stops[0]),
              to: stops?.length ? placeOf(stops.at(-1)!) : undefined,
            };
          }),
      },
    ];
  });
  return { vehicles: planned.filter((item) => item.type === "VEHICLE"), drivers: planned.filter((item) => item.type === "DRIVER"), bufferMinutes: operation.bufferMinutes, drive };
}

/** Planlanan iş; bekleme süresi işe dahildir, tampon ayrıca eklenir. */
type Timing = { pickupAt: Date; seconds: number; waitingMinutes: number; passengers: number };
export function jobOf(ride: Timing & ({ stops: Parameters<typeof placeOf>[0][] } | { points: Place[] })): Job {
  const points = "points" in ride ? ride.points : ride.stops.map(placeOf);
  const start = ride.pickupAt.getTime();
  return { start, end: start + ride.seconds * 1000 + ride.waitingMinutes * 60_000, passengers: ride.passengers, from: points[0]!, to: points.at(-1)! };
}

export const spanOf = (jobs: Job[]): [number, number] => [Math.min(...jobs.map((job) => job.start)), Math.max(...jobs.map((job) => job.end))];

export interface Reservation {
  results: RideAssessment[];
  /** Blok aralıkları: iş ve ardından bir tampon. */
  ranges: { startsAt: Date; endsAt: Date }[];
}

/**
 * Kaynakları kimlik sırasıyla kilitler ve güncel takvimle bütün ritleri yeniden denetler.
 * Tek çakışmada hiçbir rit ayrılmaz (AC-06); kaybeden güncel çakışmayı alır (EC-06).
 */
export async function reserve(tx: Tx, drive: DriveBetween, jobs: Job[], chosen: Assignment[], ignore: { bookingId?: string; rideIds?: string[] } = {}): Promise<Reservation> {
  for (const id of [...new Set(chosen.flatMap((item) => [item.vehicleId, item.driverId]))].sort()) await lockResource(tx, id);
  const plan = await loadPlan(tx, drive, ...spanOf(jobs), ignore);
  const missing = chosen.some((item) => !plan.vehicles.some(({ id }) => id === item.vehicleId) || !plan.drivers.some(({ id }) => id === item.driverId));
  if (missing || chosen.length !== jobs.length) throw new ApiError(400, "INVALID_INPUT", { field: "assignments" });
  const results = await assessRides(plan, jobs, chosen);
  const conflicts = results.flatMap((result, ride) => result.conflicts.map((conflict) => ({ ...conflict, ride })));
  if (conflicts.length) throw planConflict(conflicts);
  return { results, ranges: jobs.map((job) => ({ startsAt: new Date(job.start), endsAt: new Date(job.end + plan.bufferMinutes * 60_000) })) };
}

export const planConflict = (conflicts: (Conflict & { ride: number })[]) => new ApiError(409, "PLAN_CONFLICT", { conflicts });
