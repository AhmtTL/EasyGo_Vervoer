import type { Locale, Prisma } from "@/generated/prisma/client";
import { freezeTerms } from "@/domain/cancellation";
import { includedVat, priceRide, type PriceResult } from "@/domain/pricing";
import { checkTrip, nextSlot, pickupForArrival, pickupInstant, ARRIVAL_STEP, type TripIssue, type TripLimits, type TripRide } from "@/domain/trip";
import type { LocationProvider, VerifiedLocation } from "@/integrations/locations";
import type { Router } from "@/integrations/routing";
import { ApiError } from "@/server/api-error";
import { currentPolicy } from "@/server/cancellation-policy";
import { sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";
import { findLocation } from "@/server/locations";
import { findConflicts, nearestStarts } from "@/server/availability";
import { currentOperation } from "@/server/operations";
import { driveBetween, jobOf } from "@/server/planning";
import { tariffAt } from "@/server/pricing";

/** Formun sınırları; kapasite etkin araçların en büyüğüdür. */
export async function tripLimits(db: Db): Promise<TripLimits> {
  const [{ slotMinutes, minimumNoticeMinutes, maximumAdvanceDays, showAvailability }, vehicles] = await Promise.all([
    currentOperation(db),
    db.vehicle.aggregate({ where: { status: "ACTIVE" }, _max: { passengerCapacity: true } }),
  ]);
  return { slotMinutes, minimumNoticeMinutes, maximumAdvanceDays, showAvailability, capacity: vehicles._max.passengerCapacity ?? 0 };
}

interface Services {
  locations: LocationProvider;
  route: Router;
}

const reject = (issues: TripIssue[]) => new ApiError(422, "TRIP_INVALID", { issues });

/** Teklif satırında tutarla birlikte saklanan döküm; ekranlar fiyatı yeniden hesaplamaz. */
export type Breakdown = Pick<PriceResult, "lines" | "factor" | "minimumApplied" | "discountBps"> & { kind: TripRide["kind"]; perKmCents: number };

/** Seçilen kimlikleri sunucuda doğrular. Aynı nokta iki ayrı kayıttan seçilmiş olabilir; konum da karşılaştırılır. */
async function verifyPoints(db: Db, locations: LocationProvider, rides: TripRide[], locale: Locale): Promise<VerifiedLocation[][]> {
  const ids = [...new Set(rides.flatMap((ride) => ride.points as string[]))];
  const found = new Map<string, VerifiedLocation>();
  await Promise.all(
    ids.map(async (id) => {
      const location = await findLocation(db, locations, id, locale);
      if (location) found.set(id, location);
    }),
  );
  const issues: TripIssue[] = [];
  rides.forEach((ride, index) =>
    ride.points.forEach((id, position) => {
      const here = found.get(id!);
      const previous = position ? found.get(ride.points[position - 1]!) : undefined;
      if (!here) issues.push({ ride: index, field: `point.${position}`, problem: "PLACE" });
      else if (previous && previous.latitude === here.latitude && previous.longitude === here.longitude) issues.push({ ride: index, field: `point.${position}`, problem: "SAME_PLACE" });
    }),
  );
  if (issues.length) throw reject(issues);
  return rides.map((ride) => ride.points.map((id) => found.get(id!)!));
}

/** Rota, alış saati ve müsaitlik. Rota yoksa tutar da yoktur. Yönetici elle girerken hazırlık süresi aranmaz. */
async function schedule(db: Db, { locations, route }: Services, rides: TripRide[], locale: Locale, now: Date, staff: boolean): Promise<TimedRide[]> {
  const [allowed, { airportMarginMinutes, bufferMinutes, showAvailability }] = await Promise.all([tripLimits(db), currentOperation(db)]);
  const limits = staff ? { ...allowed, minimumNoticeMinutes: 0 } : allowed;
  const issues = checkTrip(rides, limits, now);
  if (issues.length) throw reject(issues);
  const places = await verifyPoints(db, locations, rides, locale);

  const timed = await Promise.all(
    rides.map(async (ride, index) => {
      const points = places[index]!;
      const way = await route(points).catch((error: Error) => {
        console.error("rota hizmeti yanıt vermedi:", error.name);
        throw new ApiError(503, "ROUTE_UNAVAILABLE", { ride: index });
      });
      if (!way) throw new ApiError(422, "ROUTE_NOT_FOUND", { ride: index });
      const chosen = pickupInstant(ride)!;
      const margin = ride.arrival ? airportMarginMinutes : 0;
      return { ride, points, ...way, margin, targetArrivalAt: ride.arrival ? chosen : null, pickupAt: ride.arrival ? pickupForArrival(chosen, way.seconds, margin) : chosen };
    }),
  );

  const earliestPickup = now.getTime() + limits.minimumNoticeMinutes * 60_000;
  /** Alış anını, formda sorulan saate (varış veya alış) çevirir. */
  const suggest = (item: (typeof timed)[number], pickup: number) => (item.ride.arrival ? nextSlot(pickup + item.seconds * 1000 + item.margin * 60_000, ARRIVAL_STEP) : nextSlot(pickup, limits.slotMinutes));
  timed.forEach((item, index) => {
    const at = Date.parse(item.pickupAt);
    if (at < earliestPickup) return issues.push({ ride: index, field: "time", problem: "TOO_LATE", earliest: suggest(item, earliestPickup) });
    const outward = timed[index - 1];
    if (item.ride.kind !== "RETURN" || !outward) return;
    const free = Date.parse(outward.pickupAt) + outward.seconds * 1000 + bufferMinutes * 60_000;
    if (at < free) issues.push({ ride: index, field: "time", problem: "RETURN_BUSY", earliest: suggest(item, free) });
  });
  if (issues.length) throw reject(issues);

  // AC-09: gösterim açıkken yalnız uygun başlangıç kabul edilir; kapalıyken kararı yönetici verir.
  if (showAvailability && !staff) {
    const drive = driveBetween(route);
    const jobs = timed.map((item) => jobOf({ pickupAt: new Date(item.pickupAt), seconds: item.seconds, waitingMinutes: 0, passengers: item.ride.passengers, points: item.points }));
    const taken = new Set((await findConflicts(db, drive, jobs)).map((conflict) => conflict.ride));
    for (const index of taken) {
      const [next] = await nearestStarts(db, drive, jobs[index]!, 1, { earliest: earliestPickup });
      issues.push({ ride: index, field: "time", problem: "TAKEN", earliest: next && suggest(timed[index]!, Date.parse(next)) });
    }
    if (issues.length) throw reject(issues);
  }
  return timed.map(({ ride, points, metres, seconds, margin, targetArrivalAt, pickupAt }) => ({
    kind: ride.kind,
    passengers: ride.passengers,
    metres,
    seconds,
    margin,
    targetArrivalAt: targetArrivalAt ? new Date(targetArrivalAt) : null,
    pickupAt: new Date(pickupAt),
    stops: points.map(({ source, sourceRef, label, detail, settlementCode, settlementName, latitude, longitude }, position) => ({
      seq: position + 1,
      source,
      sourceRef,
      label,
      address: source === "POPULAR" ? detail || label : [label, detail].filter(Boolean).join(", "),
      meetingPoint: source === "POPULAR" ? detail : null,
      popularPlaceId: source === "POPULAR" ? sourceRef : null,
      settlementCode,
      settlementName,
      latitude,
      longitude,
    })),
  }));
}

export interface TimedRide {
  kind: TripRide["kind"];
  passengers: number;
  metres: number;
  seconds: number;
  margin: number;
  targetArrivalAt: Date | null;
  pickupAt: Date;
  stops: Omit<Prisma.StopUncheckedCreateWithoutQuoteRideInput, "id">[];
}
export interface SpecialPrice {
  cents: number;
  reason: string;
}
interface SpecialPrices {
  prices: (SpecialPrice | null | undefined)[];
  actorId: string;
  /** Alt sınırın altına yalnız işletme sahibi inebilir. */
  owner: boolean;
}
type Reader = Pick<Prisma.TransactionClient, "serviceAreaSettlement" | "policyVersion" | "pricingVersion" | "serviceArea">;

/** Fiyat ve iptal koşulları alış anındaki tarifeyle dondurulur. Özel fiyat standart tutarı silmez, yanında saklar. */
export async function priceRides(db: Reader, rides: TimedRide[], special?: SpecialPrices) {
  const [areas, policy] = await Promise.all([
    db.serviceAreaSettlement.findMany({ where: { serviceArea: { active: true } }, select: { settlementCode: true, serviceAreaId: true, serviceArea: { select: { isCore: true } } } }),
    currentPolicy(db),
  ]);
  const areasOf = (stop: TimedRide["stops"][number]) => areas.filter((area) => area.settlementCode === stop.settlementCode);
  return Promise.all(
    rides.map(async (ride, index) => {
      const { id: pricingVersionId, tariff } = await tariffAt(db, ride.pickupAt);
      const [origin, destination] = [areasOf(ride.stops[0]!), areasOf(ride.stops.at(-1)!)];
      const price = priceRide(tariff, {
        metres: ride.metres,
        seconds: ride.seconds,
        pickupAt: ride.pickupAt.toISOString(),
        extraStops: ride.stops.length - 2,
        originAreaIds: origin.map((area) => area.serviceAreaId),
        destinationAreaIds: destination.map((area) => area.serviceAreaId),
        outOfRegion: !origin.some((area) => area.serviceArea.isCore),
        isReturn: ride.kind === "RETURN",
      });
      const { lines, factor, minimumApplied, discountBps } = price;
      const breakdown: Breakdown = { kind: ride.kind, perKmCents: tariff.perKmCents, lines, factor, minimumApplied, discountBps };
      const asked = special?.prices[index];
      const agreed = asked && asked.cents !== price.grossCents ? asked : undefined;
      if (agreed && agreed.cents < tariff.minimumCents && !special!.owner) throw new ApiError(403, "OWNER_NEEDED", { field: "price", ride: index });
      const grossCents = agreed?.cents ?? price.grossCents;
      return {
        ...ride,
        pricing: {
          pricingVersionId,
          pricingSource: agreed ? ("MANUAL" as const) : price.source,
          fixedRouteId: agreed ? null : price.fixedRouteId,
          standardCents: agreed ? price.grossCents : null,
          manualReason: agreed?.reason ?? null,
          manualApprovedById: agreed ? special!.actorId : null,
          breakdown: breakdown as unknown as Prisma.InputJsonObject,
          vatBps: tariff.vatBps,
          grossCents,
          policyVersionId: policy.id,
          ...freezeTerms(policy.policy, grossCents, ride.pickupAt),
        },
      };
    }),
  );
}
export type PricedRide = Awaited<ReturnType<typeof priceRides>>[number];

export function storeQuote(db: Pick<Prisma.TransactionClient, "quote">, items: PricedRide[], { now, expiresAt, locale, digest, createdById }: { now: Date; expiresAt: Date; locale: Locale; digest: string; createdById?: string }) {
  return db.quote.create({
    data: {
      totalCents: items.reduce((sum, item) => sum + item.pricing.grossCents, 0),
      inputDigest: sha256(digest),
      locale,
      createdAt: now,
      expiresAt,
      createdById,
      rides: {
        create: items.map(({ passengers, metres, seconds, margin, targetArrivalAt, pickupAt, stops, pricing }, index) => ({
          seq: index + 1,
          pickupAt,
          targetArrivalAt,
          passengers,
          metres,
          seconds,
          trafficMarginMinutes: margin,
          ...pricing,
          stops: { create: stops },
        })),
      },
    },
    include: quoteRides,
  });
}

/** Süreli teklif. Tutar, rota ve koşullar burada dondurulur; başvuru yalnız kimliğini geri yollar. */
export async function createQuote(db: Db, services: Services, rides: TripRide[], locale: Locale, now = new Date(), special?: SpecialPrices): Promise<QuoteView> {
  const { quoteValidityMinutes } = await currentOperation(db);
  const items = await priceRides(db, await schedule(db, services, rides, locale, now, Boolean(special)), special);
  const quote = await storeQuote(db, items, { now, locale, digest: JSON.stringify(rides), createdById: special?.actorId, expiresAt: new Date(now.getTime() + quoteValidityMinutes * 60_000) });
  return { quoteId: quote.id, totalCents: quote.totalCents, validSeconds: quoteValidityMinutes * 60, rides: quote.rides.map(rideView) };
}

export const quoteRides = { rides: { orderBy: { seq: "asc" }, include: { stops: { orderBy: { seq: "asc" } } } } } satisfies Prisma.QuoteInclude;
type LoadedRide = Prisma.QuoteRideGetPayload<(typeof quoteRides)["rides"]>;

/** Teklif, başvuru sayfası ve e-posta aynı satırı gösterir. */
export function rideView(ride: LoadedRide) {
  const { kind, perKmCents, minimumApplied } = ride.breakdown as unknown as Partial<Breakdown>;
  return {
    kind: kind ?? ("OUT" as const),
    points: ride.stops.map(({ label, address, popularPlaceId }) => ({ id: popularPlaceId ? `place:${popularPlaceId}` : null, label, address })),
    pickupAt: ride.pickupAt.toISOString(),
    targetArrivalAt: ride.targetArrivalAt?.toISOString() ?? null,
    marginMinutes: ride.trafficMarginMinutes,
    passengers: ride.passengers,
    metres: ride.metres,
    seconds: ride.seconds,
    fixed: ride.pricingSource === "FIXED",
    minimumApplied: minimumApplied ?? false,
    perKmCents: perKmCents ?? 0,
    grossCents: ride.grossCents,
    vatCents: includedVat(ride.grossCents, ride.vatBps),
    freeUntil: ride.freeUntil.toISOString(),
    rateBps: ride.rateBps,
    limitCents: ride.visibleLimitCents,
  };
}
export type RideView = ReturnType<typeof rideView>;
export interface QuoteView {
  quoteId: string;
  totalCents: number;
  /** Cihaz saati yanlış olabilir; süre fark olarak verilir. */
  validSeconds: number;
  rides: RideView[];
}

/** Kullanılmadan biten teklifler bir gün sonra silinir; rezervasyona veya öneriye bağlı olanlar kalır. */
export async function removeStaleQuotes(db: Db, limit = 50): Promise<number> {
  const stale = await db.quote.findMany({
    where: { expiresAt: { lt: new Date(Date.now() - 24 * 3_600_000) }, consumedAt: null, initialBooking: null, acceptedBooking: null, proposal: null, quoteRequest: null },
    select: { id: true },
    take: limit,
  });
  if (stale.length === 0) return 0;
  const quoteId = { in: stale.map((quote) => quote.id) };
  await db.$transaction([db.stop.deleteMany({ where: { quoteRide: { quoteId } } }), db.quoteRide.deleteMany({ where: { quoteId } }), db.quote.deleteMany({ where: { id: quoteId } })]);
  return stale.length;
}
