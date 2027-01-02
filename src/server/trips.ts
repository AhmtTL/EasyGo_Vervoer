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
import { currentOperation } from "@/server/operations";
import { tariffAt } from "@/server/pricing";

/** Formun sınırları; kapasite etkin araçların en büyüğüdür. */
export async function tripLimits(db: Db): Promise<TripLimits> {
  const [{ slotMinutes, minimumNoticeMinutes, maximumAdvanceDays }, vehicles] = await Promise.all([
    currentOperation(db),
    db.vehicle.aggregate({ where: { status: "ACTIVE" }, _max: { passengerCapacity: true } }),
  ]);
  return { slotMinutes, minimumNoticeMinutes, maximumAdvanceDays, capacity: vehicles._max.passengerCapacity ?? 0 };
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

/** Rota, alış saati, fiyat ve iptal koşulları. Rota yoksa tutar da yoktur. */
async function calculate(db: Db, { locations, route }: Services, rides: TripRide[], locale: Locale, now: Date) {
  const [limits, { airportMarginMinutes, bufferMinutes }] = await Promise.all([tripLimits(db), currentOperation(db)]);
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
  timed.forEach((item, index) => {
    /** Alış anını, formda sorulan saate (varış veya alış) çevirir. */
    const suggest = (pickup: number) => (item.ride.arrival ? nextSlot(pickup + item.seconds * 1000 + item.margin * 60_000, ARRIVAL_STEP) : nextSlot(pickup, limits.slotMinutes));
    const at = Date.parse(item.pickupAt);
    if (at < earliestPickup) return issues.push({ ride: index, field: "time", problem: "TOO_LATE", earliest: suggest(earliestPickup) });
    const outward = timed[index - 1];
    if (item.ride.kind !== "RETURN" || !outward) return;
    const free = Date.parse(outward.pickupAt) + outward.seconds * 1000 + bufferMinutes * 60_000;
    if (at < free) issues.push({ ride: index, field: "time", problem: "RETURN_BUSY", earliest: suggest(free) });
  });
  if (issues.length) throw reject(issues);

  const [areas, policy] = await Promise.all([
    db.serviceAreaSettlement.findMany({ where: { serviceArea: { active: true } }, select: { settlementCode: true, serviceAreaId: true, serviceArea: { select: { isCore: true } } } }),
    currentPolicy(db),
  ]);
  const areasOf = (location: VerifiedLocation) => areas.filter((area) => area.settlementCode === location.settlementCode);
  return Promise.all(
    timed.map(async ({ ride, points, metres, seconds, margin, targetArrivalAt, pickupAt }) => {
      const { id: pricingVersionId, tariff } = await tariffAt(db, new Date(pickupAt));
      const [origin, destination] = [areasOf(points[0]!), areasOf(points.at(-1)!)];
      const price = priceRide(tariff, {
        metres,
        seconds,
        pickupAt,
        extraStops: points.length - 2,
        originAreaIds: origin.map((area) => area.serviceAreaId),
        destinationAreaIds: destination.map((area) => area.serviceAreaId),
        outOfRegion: !origin.some((area) => area.serviceArea.isCore),
        isReturn: ride.kind === "RETURN",
      });
      const { lines, factor, minimumApplied, discountBps } = price;
      const breakdown: Breakdown = { kind: ride.kind, perKmCents: tariff.perKmCents, lines, factor, minimumApplied, discountBps };
      return { ride, points, metres, seconds, margin, targetArrivalAt, pickupAt, pricingVersionId, price, vatBps: tariff.vatBps, breakdown, policyVersionId: policy.id, terms: freezeTerms(policy.policy, price.grossCents, new Date(pickupAt)) };
    }),
  );
}

/** Süreli teklif. Tutar, rota ve koşullar burada dondurulur; başvuru yalnız kimliğini geri yollar. */
export async function createQuote(db: Db, services: Services, rides: TripRide[], locale: Locale, now = new Date()): Promise<QuoteView> {
  const { quoteValidityMinutes } = await currentOperation(db);
  const items = await calculate(db, services, rides, locale, now);
  const quote = await db.quote.create({
    data: {
      totalCents: items.reduce((sum, item) => sum + item.price.grossCents, 0),
      inputDigest: sha256(JSON.stringify(rides)),
      locale,
      createdAt: now,
      expiresAt: new Date(now.getTime() + quoteValidityMinutes * 60_000),
      rides: {
        create: items.map(({ ride, points, metres, seconds, margin, targetArrivalAt, pickupAt, pricingVersionId, price, vatBps, breakdown, policyVersionId, terms }, index) => ({
          seq: index + 1,
          pickupAt,
          targetArrivalAt,
          passengers: ride.passengers,
          metres,
          seconds,
          trafficMarginMinutes: margin,
          pricingSource: price.source,
          pricingVersionId,
          fixedRouteId: price.fixedRouteId,
          breakdown: breakdown as unknown as Prisma.InputJsonObject,
          vatBps,
          grossCents: price.grossCents,
          policyVersionId,
          ...terms,
          stops: {
            create: points.map(({ source, sourceRef, label, detail, settlementCode, settlementName, latitude, longitude }, position) => ({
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
          },
        })),
      },
    },
    include: quoteRides,
  });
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
