import { includedVat } from "@/domain/pricing";

export interface CostRates {
  perKmCents: number | null;
  perHourCents: number | null;
  extraPerRideCents: number | null;
}
export interface CostedRide {
  emptyBeforeMetres: number;
  loadedMetres: number;
  emptyAfterMetres: number;
  totalSeconds: number;
  grossCents: number;
  vatBps: number;
}

/** BR-06. Kilometre veya saat maliyeti girilmemişse sonuç bilinmiyordur; müşteri fiyatı maliyet sayılmaz. */
export function estimateCosts(rates: CostRates, ride: CostedRide) {
  const totalMetres = ride.emptyBeforeMetres + ride.loadedMetres + ride.emptyAfterMetres;
  const netCents = ride.grossCents - includedVat(ride.grossCents, ride.vatBps);
  if (rates.perKmCents === null || rates.perHourCents === null) return { totalMetres, netCents, known: false as const };
  const distanceCents = Math.round((totalMetres * rates.perKmCents) / 1000);
  const timeCents = Math.round((ride.totalSeconds * rates.perHourCents) / 3600);
  const totalCents = distanceCents + timeCents + (rates.extraPerRideCents ?? 0);
  return { totalMetres, netCents, known: true as const, distanceCents, timeCents, totalCents, resultCents: netCents - totalCents };
}
