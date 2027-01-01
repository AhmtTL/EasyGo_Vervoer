import { Temporal } from "temporal-polyfill";

export const TIME_ZONE = "Europe/Amsterdam";

export type LocalTimeResult =
  | { kind: "valid"; instant: string }
  /** İlkbaharda atlanan saat. next: o gün geçerli ilk saat. */
  | { kind: "gap"; next: string }
  /** Sonbaharda iki kez yaşanan saat; seçim kullanıcıya sorulur. */
  | { kind: "ambiguous"; first: string; second: string }
  | { kind: "invalid" };

/** Amsterdam yerel tarih ve saatini mutlak ana çevirir. Belirsiz saatte sessizce seçim yapmaz. */
export function resolveLocalTime(date: string, time: string): LocalTimeResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { kind: "invalid" };
  let local: Temporal.PlainDateTime;
  try {
    local = Temporal.PlainDateTime.from(`${date}T${time}`, { overflow: "reject" });
  } catch {
    return { kind: "invalid" };
  }
  const earlier = local.toZonedDateTime(TIME_ZONE, { disambiguation: "earlier" });
  const later = local.toZonedDateTime(TIME_ZONE, { disambiguation: "later" });
  if (earlier.epochMilliseconds === later.epochMilliseconds) return { kind: "valid", instant: iso(earlier) };
  // Boşlukta iki çözüm de istenen saatten farklıdır; ikinci kez yaşanan saatte aynıdır.
  if (!later.toPlainDateTime().equals(local)) {
    const transition = earlier.getTimeZoneTransition("next") ?? later;
    return { kind: "gap", next: transition.toPlainTime().toString({ smallestUnit: "minute" }) };
  }
  return { kind: "ambiguous", first: iso(earlier), second: iso(later) };
}

const iso = (value: Temporal.ZonedDateTime) => value.toInstant().toString({ smallestUnit: "second" });

export function toLocal(instant: string): { date: string; time: string } {
  const local = Temporal.Instant.from(instant).toZonedDateTimeISO(TIME_ZONE);
  return { date: local.toPlainDate().toString(), time: local.toPlainTime().toString({ smallestUnit: "minute" }) };
}

export const today = (): string => Temporal.Now.plainDateISO(TIME_ZONE).toString();

export const addDays = (date: string, days: number): string => Temporal.PlainDate.from(date).add({ days }).toString();

export const addMonths = (date: string, months: number): string => Temporal.PlainDate.from(date).add({ months }).toString();

/** Pazartesi başlangıçlı hafta. */
export function startOfWeek(date: string): string {
  const value = Temporal.PlainDate.from(date);
  return value.subtract({ days: value.dayOfWeek - 1 }).toString();
}

export const startOfMonth = (date: string): string => Temporal.PlainDate.from(date).with({ day: 1 }).toString();

/** Ayı kapsayan tam haftaların günleri. */
export function monthGrid(date: string): string[] {
  const month = Temporal.PlainDate.from(startOfMonth(date));
  const first = startOfWeek(month.toString());
  const leading = Temporal.PlainDate.from(first).until(month).days;
  const weeks = Math.ceil((leading + month.daysInMonth) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));
}
