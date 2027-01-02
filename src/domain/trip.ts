import { addDays, resolveLocalTime, toLocal } from "@/domain/local-time";

export const MAX_RIDES = 6;
export const MAX_STOPS = 6;
/** Varış saati ve ondan hesaplanan alış bu adımla yazılır. */
export const ARRIVAL_STEP = 5;

export interface TripLimits {
  slotMinutes: number;
  minimumNoticeMinutes: number;
  maximumAdvanceDays: number;
  /** Formda yalnız uygun başlangıçlar görünür (AC-09). */
  showAvailability?: boolean;
  capacity: number;
}

export interface TripRide {
  kind: "OUT" | "RETURN" | "EXTRA";
  /** Alış, sıralı ara duraklar ve varış; seçilmemiş nokta null'dır. */
  points: (string | null)[];
  date: string;
  time: string;
  /** Sonbaharda iki kez yaşanan saatte hangisi. */
  occurrence?: "first" | "second";
  passengers: number;
  /** Saat, alış değil havalimanında istenen varış saatidir. */
  arrival?: boolean;
}

export type TripProblem = "PLACE" | "SAME_PLACE" | "DATE" | "TIME" | "TIME_TWICE" | "TOO_SOON" | "TOO_FAR" | "CAPACITY" | "RETURN_EARLY" | "RETURN_BUSY" | "TOO_LATE" | "TAKEN";
export interface TripIssue {
  ride: number;
  field: "date" | "time" | "passengers" | `point.${number}`;
  problem: TripProblem;
  /** Uygun en erken an; yolcuya önerilir, kendiliğinden uygulanmaz. */
  earliest?: string;
}

const MINUTE = 60_000;
/** BR-04: hedef varış − sürüş − trafik payı. Küsurat yolcunun lehine, daha erken alışa yuvarlanır. */
export const pickupForArrival = (arrivalAt: string, seconds: number, marginMinutes: number) => new Date(Math.floor((Date.parse(arrivalAt) - seconds * 1000 - marginMinutes * MINUTE) / (ARRIVAL_STEP * MINUTE)) * ARRIVAL_STEP * MINUTE).toISOString();
/** Anı sonraki dilime yuvarlar; Amsterdam farkı tam saat olduğundan dilimler UTC ile aynıdır. */
export const nextSlot = (at: number, stepMinutes: number) => new Date(Math.ceil(at / (stepMinutes * MINUTE)) * stepMinutes * MINUTE).toISOString();

/** Kesin an; eksik, geçersiz veya hangisi olduğu seçilmemiş saatte undefined. */
export function pickupInstant({ date, time, occurrence }: Pick<TripRide, "date" | "time" | "occurrence">): string | undefined {
  const result = resolveLocalTime(date, time);
  if (result.kind === "valid") return result.instant;
  return result.kind === "ambiguous" && occurrence ? result[occurrence] : undefined;
}

/** BR-01. Aynı kural formda ve sunucuda çalışır. Şehir adı değil, ardışık noktaların kimliği karşılaştırılır. */
export function checkTrip(rides: TripRide[], limits: TripLimits, now: Date): TripIssue[] {
  const issues: TripIssue[] = [];
  const lastDay = addDays(toLocal(now.toISOString()).date, limits.maximumAdvanceDays);
  const earliest = now.getTime() + limits.minimumNoticeMinutes * 60_000;
  rides.forEach((ride, index) => {
    const add = (field: TripIssue["field"], problem: TripProblem) => issues.push({ ride: index, field, problem });
    ride.points.forEach((point, position) => {
      if (!point) add(`point.${position}`, "PLACE");
      else if (point === ride.points[position - 1]) add(`point.${position}`, "SAME_PLACE");
    });
    if (ride.passengers > limits.capacity) add("passengers", "CAPACITY");
    if (!ride.date) add("date", "DATE");
    if (!ride.time) add("time", "TIME");
    if (!ride.date || !ride.time) return;

    const at = pickupInstant(ride);
    if (!at) return add("time", resolveLocalTime(ride.date, ride.time).kind === "ambiguous" ? "TIME_TWICE" : "TIME");
    if (Number(ride.time.slice(3)) % (ride.arrival ? ARRIVAL_STEP : limits.slotMinutes)) return add("time", "TIME");
    if (Date.parse(at) < earliest) return add("time", "TOO_SOON");
    if (ride.date > lastDay) return add("date", "TOO_FAR");
    const outward = rides[index - 1];
    // Varış saatli dönüşün alışı ancak rota hesaplanınca bilinir; onu sunucu denetler.
    const outwardAt = !ride.arrival && !outward?.arrival && ride.kind === "RETURN" && outward && pickupInstant(outward);
    if (outwardAt && Date.parse(at) <= Date.parse(outwardAt)) add("time", "RETURN_EARLY");
  });
  return issues;
}
