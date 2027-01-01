import type { Locale } from "@/generated/prisma/client";
import { priceRide } from "@/domain/pricing";
import { checkTrip, pickupInstant, type TripIssue, type TripLimits, type TripRide } from "@/domain/trip";
import type { LocationProvider, VerifiedLocation } from "@/integrations/locations";
import type { Router } from "@/integrations/routing";
import { ApiError } from "@/server/api-error";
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

/** Rotayı ve fiyatı yalnız doğrulanmış noktalardan hesaplar. Rota yoksa tutar da yoktur. */
export async function previewTrip(db: Db, { locations, route }: Services, rides: TripRide[], locale: Locale, now = new Date()) {
  const issues = checkTrip(rides, await tripLimits(db), now);
  if (issues.length) throw reject(issues);

  const ids = [...new Set(rides.flatMap((ride) => ride.points as string[]))];
  const found = new Map<string, VerifiedLocation>();
  await Promise.all(
    ids.map(async (id) => {
      const location = await findLocation(db, locations, id, locale);
      if (location) found.set(id, location);
    }),
  );
  rides.forEach((ride, index) =>
    ride.points.forEach((id, position) => {
      const here = found.get(id!);
      const previous = position ? found.get(ride.points[position - 1]!) : undefined;
      if (!here) issues.push({ ride: index, field: `point.${position}`, problem: "PLACE" });
      // Aynı nokta iki ayrı kayıttan seçilmiş olabilir.
      else if (previous && previous.latitude === here.latitude && previous.longitude === here.longitude) issues.push({ ride: index, field: `point.${position}`, problem: "SAME_PLACE" });
    }),
  );
  if (issues.length) throw reject(issues);

  const areas = await db.serviceAreaSettlement.findMany({ where: { serviceArea: { active: true } }, select: { settlementCode: true, serviceAreaId: true, serviceArea: { select: { isCore: true } } } });
  const areasOf = (location: VerifiedLocation) => areas.filter((area) => area.settlementCode === location.settlementCode);

  const priced = await Promise.all(
    rides.map(async (ride, index) => {
      const points = ride.points.map((id) => found.get(id!)!);
      const pickupAt = pickupInstant(ride)!;
      const way = await route(points).catch((error: Error) => {
        console.error("rota hizmeti yanıt vermedi:", error.name);
        throw new ApiError(503, "ROUTE_UNAVAILABLE", { ride: index });
      });
      if (!way) throw new ApiError(422, "ROUTE_NOT_FOUND", { ride: index });
      const { tariff } = await tariffAt(db, new Date(pickupAt));
      const [origin, destination] = [areasOf(points[0]!), areasOf(points.at(-1)!)];
      const price = priceRide(tariff, {
        ...way,
        pickupAt,
        extraStops: points.length - 2,
        originAreaIds: origin.map((area) => area.serviceAreaId),
        destinationAreaIds: destination.map((area) => area.serviceAreaId),
        outOfRegion: !origin.some((area) => area.serviceArea.isCore),
        isReturn: ride.kind === "RETURN",
      });
      return {
        kind: ride.kind,
        from: points[0]!.label,
        to: points.at(-1)!.label,
        stops: points.length - 2,
        pickupAt,
        ...way,
        perKmCents: tariff.perKmCents,
        fixed: price.source === "FIXED",
        minimumApplied: price.minimumApplied,
        grossCents: price.grossCents,
      };
    }),
  );
  return { rides: priced, totalCents: priced.reduce((sum, ride) => sum + ride.grossCents, 0) };
}
export type TripPreview = Awaited<ReturnType<typeof previewTrip>>;
