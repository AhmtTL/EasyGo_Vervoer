import { resolveLocalTime, toLocal } from "@/domain/local-time";

/** Anı form alanlarına çevirir; iki kez yaşanan saatte hangisi olduğu da yazılır. */
export function momentOf(instant: string): { date: string; time: string; occurrence?: "first" | "second" } {
  const { date, time } = toLocal(instant);
  const result = resolveLocalTime(date, time);
  return result.kind === "ambiguous" ? { date, time, occurrence: Date.parse(result.first) === Date.parse(instant) ? "first" : "second" } : { date, time };
}
