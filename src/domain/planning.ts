import { Temporal } from "temporal-polyfill";
import { addDays, resolveLocalTime, toLocal } from "@/domain/local-time";

const MINUTE = 60_000;
/** Aynı güne veya bu aralığa düşen komşu işler tek sürüş dizisi sayılır; aksi hâlde araç üsten çıkar, üsse döner. */
const SAME_RUN = 6 * 60 * MINUTE;

export interface Place {
  latitude: number;
  longitude: number;
  settlementCode: string | null;
}
export interface Drive {
  metres: number;
  seconds: number;
}
/** Yol bulunamazsa null. */
export type DriveBetween = (from: Place, to: Place) => Promise<Drive | null>;

export interface Span {
  start: number;
  end: number;
}
export interface WorkHours {
  resourceId: string | null;
  weekday: number;
  startMinute: number;
  endMinute: number;
  validFrom: string;
  validUntil: string | null;
}
export interface HoursException {
  resourceId: string | null;
  kind: "CLOSED" | "OTHER_HOURS" | "HOLIDAY" | "VACATION";
  dateFrom: string;
  dateTo: string;
  startMinute: number | null;
  endMinute: number | null;
}

export const isoWeekday = (date: string) => Temporal.PlainDate.from(date).dayOfWeek;

/** Yerel dakikayı ana çevirir. Atlanan saat ilk geçerli ana, iki kez yaşanan saat aralığı geniş tutan ana gider. */
export function instantOf(date: string, minute: number, edge: "start" | "end"): number {
  const day = minute === 1440 ? addDays(date, 1) : date;
  const clock = minute % 1440;
  const time = `${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
  const result = resolveLocalTime(day, time);
  if (result.kind === "valid") return Date.parse(result.instant);
  if (result.kind === "ambiguous") return Date.parse(edge === "start" ? result.first : result.second);
  if (result.kind === "gap") return instantOf(day, Number(result.next.slice(0, 2)) * 60 + Number(result.next.slice(3)), edge);
  throw new RangeError(`geçersiz gün: ${date}`);
}

/** O günün çalışma dakikaları. Gün istisnası yalnız kapsadığı günlerde haftalık vardiyanın yerini alır. */
export function minutesOn(resourceId: string | null, date: string, windows: WorkHours[], exceptions: HoursException[]): { startMinute: number; endMinute: number }[] {
  const special = exceptions.filter((item) => (item.resourceId === null || item.resourceId === resourceId) && item.dateFrom <= date && item.dateTo >= date);
  if (special.some((item) => item.kind !== "OTHER_HOURS")) return [];
  const own = special.filter((item) => item.resourceId !== null);
  const hours = own.length ? own : special;
  if (hours.length) return hours.map((item) => ({ startMinute: item.startMinute!, endMinute: item.endMinute! }));
  const valid = windows.filter((item) => item.weekday === isoWeekday(date) && item.validFrom <= date && (item.validUntil === null || item.validUntil >= date));
  const personal = valid.filter((item) => item.resourceId !== null && item.resourceId === resourceId);
  return personal.length ? personal : valid.filter((item) => item.resourceId === null);
}

/** Bitişik günlerin vardiyaları birleşir; gece yarısını aşan rit tek aralıkta kalabilir. */
export function openSpans(resourceId: string | null, from: string, to: string, windows: WorkHours[], exceptions: HoursException[]): Span[] {
  const spans: Span[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const { startMinute, endMinute } of minutesOn(resourceId, date, windows, exceptions)) spans.push({ start: instantOf(date, startMinute, "start"), end: instantOf(date, endMinute, "end") });
  }
  spans.sort((a, b) => a.start - b.start);
  return spans.reduce<Span[]>((merged, span) => {
    const last = merged.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
    return merged;
  }, []);
}

/** Takvimde yer kaplayan kayıt. end, işten sonraki tamponu da içerir. */
export interface Busy extends Span {
  kind: "RIDE" | "HOLD" | "CLOSED";
  ref: string | null;
  bookingId: string | null;
  from?: Place;
  to?: Place;
}
export interface PlannedResource {
  id: string;
  name: string;
  type: "VEHICLE" | "DRIVER";
  active: boolean;
  capacity: number | null;
  base: Place | null;
  open: Span[];
  busy: Busy[];
}
export interface Job extends Span {
  from: Place;
  to: Place;
  passengers: number;
}

export type ConflictKind = "INACTIVE" | "CAPACITY" | "HOURS" | "RIDE" | "HOLD" | "CLOSED" | "TRAVEL_BEFORE" | "TRAVEL_AFTER";
export interface Conflict {
  kind: ConflictKind;
  resourceId: string;
  resource: string;
  ref: string | null;
  bookingId: string | null;
  from: string | null;
  to: string | null;
}
export interface Assessment {
  resourceId: string;
  name: string;
  conflicts: Conflict[];
  previous: Busy | null;
  next: Busy | null;
  /** null: konum veya yol bilinmiyor. */
  approach: Drive | null;
  onward: Drive | null;
}

const localDate = (instant: number) => toLocal(new Date(instant).toISOString()).date;
const sameRun = (earlier: number, later: number) => later - earlier < SAME_RUN || localDate(earlier) === localDate(later);

/** BR-05: önceki bitiş + tampon + boş sürüş ≤ alış; aynı kural sonraki işe de uygulanır. */
export async function assess(resource: PlannedResource, job: Job, bufferMinutes: number, drive: DriveBetween): Promise<Assessment> {
  const conflicts: Conflict[] = [];
  const add = (kind: ConflictKind, busy?: Busy, span: Partial<Span> = {}) => {
    const iso = (value?: number) => (value === undefined ? null : new Date(value).toISOString());
    conflicts.push({ kind, resourceId: resource.id, resource: resource.name, ref: busy?.ref ?? null, bookingId: busy?.bookingId ?? null, from: iso(span.start ?? busy?.start), to: iso(span.end ?? busy?.end) });
  };
  const ready = job.end + bufferMinutes * MINUTE;
  if (!resource.active) add("INACTIVE");
  if (resource.capacity !== null && resource.capacity < job.passengers) add("CAPACITY");
  if (!resource.open.some((span) => span.start <= job.start && span.end >= job.end)) add("HOURS");
  for (const busy of resource.busy) if (busy.start < ready && busy.end > job.start) add(busy.kind, busy);

  const rides = resource.busy.filter((busy) => busy.from && busy.to);
  const previous = rides.filter((busy) => busy.end <= job.start && sameRun(busy.end, job.start)).sort((a, b) => b.end - a.end)[0] ?? null;
  const next = rides.filter((busy) => busy.start >= ready && sameRun(ready, busy.start)).sort((a, b) => a.start - b.start)[0] ?? null;
  const [approach, onward] = await Promise.all([
    previous ? drive(previous.to!, job.from) : resource.base && drive(resource.base, job.from),
    next ? drive(job.to, next.from!) : resource.base && drive(job.to, resource.base),
  ]);
  if (previous && approach && previous.end + approach.seconds * 1000 > job.start) add("TRAVEL_BEFORE", previous, { end: previous.end + approach.seconds * 1000 });
  if (next && onward && ready + onward.seconds * 1000 > next.start) add("TRAVEL_AFTER", next, { start: next.start - onward.seconds * 1000 });
  return { resourceId: resource.id, name: resource.name, conflicts, previous, next, approach, onward };
}

export interface Plan {
  vehicles: PlannedResource[];
  drivers: PlannedResource[];
  bufferMinutes: number;
  drive: DriveBetween;
}
export interface Assignment {
  vehicleId: string;
  driverId: string;
}
export interface RideAssessment {
  vehicle: Assessment;
  driver: Assessment;
  conflicts: Conflict[];
  /** Bu rit için uygun kaynaklar; seçim listeleri bunları öne alır. */
  freeVehicles: string[];
  freeDrivers: string[];
}

/** Bütün ritler birlikte denetlenir; aynı rezervasyonun ritleri de birbirinin komşusudur. */
export async function assessRides(plan: Plan, jobs: Job[], chosen: (Assignment | undefined)[] = []): Promise<RideAssessment[]> {
  const extra = new Map<string, Busy[]>();
  const results: RideAssessment[] = new Array(jobs.length);
  const order = jobs.map((_, index) => index).sort((a, b) => jobs[a]!.start - jobs[b]!.start);
  for (const index of order) {
    const job = jobs[index]!;
    const look = async (resources: PlannedResource[], wanted?: string) => {
      const all = await Promise.all(resources.map((item) => assess({ ...item, busy: [...item.busy, ...(extra.get(item.id) ?? [])] }, job, plan.bufferMinutes, plan.drive)));
      const free = all.filter((item) => item.conflicts.length === 0).map((item) => item.resourceId);
      const fewest = [...all].sort((a, b) => a.conflicts.length - b.conflicts.length)[0];
      return { free, best: wanted ? all.find((item) => item.resourceId === wanted) : fewest };
    };
    const [vehicle, driver] = await Promise.all([look(plan.vehicles, chosen[index]?.vehicleId), look(plan.drivers, chosen[index]?.driverId)]);
    if (!vehicle.best || !driver.best) throw new RangeError("araç veya şoför kaydı yok");
    for (const id of [vehicle.best.resourceId, driver.best.resourceId]) {
      extra.set(id, [...(extra.get(id) ?? []), { kind: "RIDE", start: job.start, end: job.end + plan.bufferMinutes * MINUTE, ref: null, bookingId: null, from: job.from, to: job.to }]);
    }
    results[index] = { vehicle: vehicle.best, driver: driver.best, conflicts: [...vehicle.best.conflicts, ...driver.best.conflicts], freeVehicles: vehicle.free, freeDrivers: driver.free };
  }
  return results;
}

/** Aralıktaki uygun başlangıçlar. Yalnız anlar döner; kaynak ve müşteri bilgisi taşımaz. */
export async function freeStarts(plan: Plan, job: Omit<Job, "start" | "end"> & { durationMs: number }, from: number, to: number, stepMinutes: number): Promise<number[]> {
  const step = stepMinutes * MINUTE;
  const starts: number[] = [];
  for (let start = Math.ceil(from / step) * step; start < to; start += step) {
    const candidate = { ...job, start, end: start + job.durationMs };
    const fits = async (resources: PlannedResource[]) => {
      for (const item of resources) {
        // Vardiya dışındaki anlar yol sorulmadan elenir.
        if (!item.open.some((span) => span.start <= candidate.start && span.end >= candidate.end)) continue;
        if ((await assess(item, candidate, plan.bufferMinutes, plan.drive)).conflicts.length === 0) return true;
      }
      return false;
    };
    if ((await fits(plan.vehicles)) && (await fits(plan.drivers))) starts.push(start);
  }
  return starts;
}
