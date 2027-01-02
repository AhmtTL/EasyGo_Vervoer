import type { DayExceptionKind, Locale, Prisma } from "@/generated/prisma/client";
import { addDays, today, toLocal } from "@/domain/local-time";
import { assessRides, freeStarts, openSpans, type Conflict, type DriveBetween, type Job, type Plan } from "@/domain/planning";
import type { LocationProvider } from "@/integrations/locations";
import type { Router } from "@/integrations/routing";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";
import { findLocation } from "@/server/locations";
import { currentOperation } from "@/server/operations";
import { loadPlan, spanOf, workRules } from "@/server/planning";
import type { AffectedRide } from "@/server/resources";

type Tx = Prisma.TransactionClient;
const day = (date: string) => new Date(date);
const text = (date: Date) => date.toISOString().slice(0, 10);
const serialize = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('work-hours'))`;

/** Haftanın günü başına, bugün geçerli ve ileride başlayacak saatler. */
export async function listHours(db: Db) {
  const now = today();
  const [windows, exceptions, resources] = await Promise.all([
    db.workWindow.findMany({ where: { resourceId: null, OR: [{ validUntil: null }, { validUntil: { gte: day(now) } }] }, orderBy: [{ weekday: "asc" }, { validFrom: "asc" }, { startMinute: "asc" }] }),
    db.dayException.findMany({ where: { dateTo: { gte: day(now) } }, orderBy: [{ dateFrom: "asc" }, { createdAt: "asc" }] }),
    db.resource.findMany({ orderBy: { createdAt: "asc" }, include: { vehicle: { select: { name: true } }, driver: { select: { name: true } } } }),
  ]);
  const nameOf = new Map(resources.map((item) => [item.id, (item.vehicle ?? item.driver)!.name]));
  return {
    week: [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const own = windows.filter((item) => item.weekday === weekday);
      const hours = (rows: typeof own) => rows.map(({ startMinute, endMinute }) => ({ startMinute, endMinute }));
      return { weekday, now: hours(own.filter((item) => text(item.validFrom) <= now)), later: [...Map.groupBy(own.filter((item) => text(item.validFrom) > now), (item) => text(item.validFrom))].map(([from, rows]) => ({ from, hours: hours(rows) })) };
    }),
    exceptions: exceptions.map(({ id, kind, dateFrom, dateTo, startMinute, endMinute, reason, resourceId }) => ({ id, kind, dateFrom: text(dateFrom), dateTo: text(dateTo), startMinute, endMinute, reason, resourceId, resource: resourceId ? (nameOf.get(resourceId) ?? null) : null })),
    resources: resources.map((item) => ({ id: item.id, type: item.type, name: nameOf.get(item.id)! })),
  };
}
export type HoursView = Awaited<ReturnType<typeof listHours>>;

/** Yeni saatlerin dışında kalan onaylı veya müşteriye önerilmiş ritler. */
async function ridesOutside(tx: Tx, from: string, to: string | null): Promise<AffectedRide[]> {
  const blocks = await tx.block.findMany({
    where: { active: true, type: { in: ["CONFIRMED", "HOLD"] }, endsAt: { gt: new Date() }, startsAt: { gte: new Date(Date.parse(from) - 24 * 3_600_000), ...(to && { lt: new Date(Date.parse(to) + 2 * 24 * 3_600_000) }) } },
    orderBy: { startsAt: "asc" },
    include: { ride: { include: { booking: { select: { ref: true } }, acceptedQuoteRide: { select: { seconds: true, waitingMinutes: true, passengers: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } } } } },
  });
  if (!blocks.length) return [];
  const last = toLocal(blocks.at(-1)!.endsAt.toISOString()).date;
  const { windows, exceptions } = await workRules(tx, addDays(from, -1), addDays(last, 1));
  const affected = new Map<string, AffectedRide>();
  for (const { ride, resourceId, startsAt } of blocks) {
    const start = startsAt.getTime();
    const end = start + ride!.acceptedQuoteRide.seconds * 1000 + ride!.acceptedQuoteRide.waitingMinutes * 60_000;
    const date = toLocal(startsAt.toISOString()).date;
    if (openSpans(resourceId, addDays(date, -1), addDays(date, 2), windows, exceptions).some((span) => span.start <= start && span.end >= end)) continue;
    const { stops, passengers } = ride!.acceptedQuoteRide;
    affected.set(ride!.id, { id: ride!.bookingId, ref: ride!.booking.ref, pickupAt: startsAt.toISOString(), from: stops[0]?.label ?? "", to: stops.at(-1)?.label ?? "", passengers });
  }
  return [...affected.values()];
}

export interface DayHours {
  weekday: number;
  validFrom: string;
  hours: { startMinute: number; endMinute: number }[];
  /** Saat dışında kalan onaylı işler bilerek korunur. */
  keepRides: boolean;
}

/** Bir günün haftalık saatleri verilen tarihten itibaren değişir; geçmiş günler eski saatle kalır. */
export async function saveDayHours(tx: Tx, actor: Actor, { weekday, validFrom, hours, keepRides }: DayHours): Promise<string> {
  await serialize(tx);
  if (validFrom < today()) throw new ApiError(422, "INVALID_PERIOD", { field: "validFrom" });
  const sorted = hours.toSorted((a, b) => a.startMinute - b.startMinute);
  if (sorted.some((item, index) => item.endMinute <= item.startMinute || (index > 0 && item.startMinute < sorted[index - 1]!.endMinute))) throw new ApiError(422, "HOURS_OVERLAP", { field: "hours" });
  const from = day(validFrom);
  const before = await tx.workWindow.findMany({ where: { resourceId: null, weekday, validFrom: { lte: from }, OR: [{ validUntil: null }, { validUntil: { gte: from } }] }, orderBy: { startMinute: "asc" } });
  // Önceden de saat dışında olan iş bu değişiklikten etkilenmez.
  const already = new Set((await ridesOutside(tx, validFrom, null)).map((ride) => ride.id + ride.pickupAt));
  await tx.workWindow.deleteMany({ where: { resourceId: null, weekday, validFrom: { gte: from } } });
  await tx.workWindow.updateMany({ where: { resourceId: null, weekday, validFrom: { lt: from }, OR: [{ validUntil: null }, { validUntil: { gte: from } }] }, data: { validUntil: day(addDays(validFrom, -1)) } });
  await tx.workWindow.createMany({ data: sorted.map((item) => ({ weekday, ...item, validFrom: from })) });
  const rides = (await ridesOutside(tx, validFrom, null)).filter((ride) => !already.has(ride.id + ride.pickupAt));
  if (rides.length && !keepRides) throw new ApiError(409, "HOURS_AFFECT_RIDES", { rides });
  const show = (rows: { startMinute: number; endMinute: number }[]) => rows.map((item) => `${clock(item.startMinute)}–${clock(item.endMinute)}`).join(", ") || "–";
  await audit(tx, actor, { action: "hours.saved", targetType: "availability", targetId: `${weekday}`, before: { hours: show(before) }, after: { weekday, validFrom, hours: show(sorted) } });
  return String(weekday);
}
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export interface ExceptionInput {
  kind: DayExceptionKind;
  dateFrom: string;
  dateTo: string;
  startMinute: number | null;
  endMinute: number | null;
  resourceId: string | null;
  reason: string | null;
}

/** AC-08: yalnız seçilen günler değişir. O günlerde onaylı iş varsa önce o iş çözülür. */
export async function addException(tx: Tx, actor: Actor, input: ExceptionInput): Promise<string> {
  await serialize(tx);
  if (input.dateTo < input.dateFrom || input.dateTo < today()) throw new ApiError(422, "INVALID_PERIOD", { field: "dateTo" });
  if (input.resourceId && !(await tx.resource.findUnique({ where: { id: input.resourceId } }))) throw new ApiError(404, "NOT_FOUND");
  const [dateFrom, dateTo] = [day(input.dateFrom), day(input.dateTo)];
  if (await tx.dayException.findFirst({ where: { resourceId: input.resourceId, dateFrom: { lte: dateTo }, dateTo: { gte: dateFrom } } })) throw new ApiError(409, "EXCEPTION_EXISTS", { field: "dateFrom" });
  const other = input.kind === "OTHER_HOURS";
  const created = await tx.dayException.create({ data: { ...input, dateFrom, dateTo, startMinute: other ? input.startMinute : null, endMinute: other ? input.endMinute : null, createdById: actor.id } });
  const rides = await ridesOutside(tx, input.dateFrom, input.dateTo);
  const inside = rides.filter((ride) => toLocal(ride.pickupAt).date >= addDays(input.dateFrom, -1) && toLocal(ride.pickupAt).date <= input.dateTo);
  if (inside.length) throw new ApiError(409, "EXCEPTION_HAS_RIDES", { rides: inside });
  await audit(tx, actor, { action: "exception.added", targetType: "availability", targetId: created.id, after: { kind: input.kind, from: input.dateFrom, to: input.dateTo }, reason: input.reason ?? undefined });
  return created.id;
}

export async function removeException(tx: Tx, actor: Actor, id: string): Promise<string> {
  await serialize(tx);
  const found = await tx.dayException.findUnique({ where: { id } });
  if (!found) throw new ApiError(404, "NOT_FOUND");
  await tx.dayException.delete({ where: { id } });
  await audit(tx, actor, { action: "exception.removed", targetType: "availability", targetId: id, before: { kind: found.kind, from: text(found.dateFrom), to: text(found.dateTo) } });
  return id;
}

export interface CustomerSettings {
  showAvailability: boolean;
  slotMinutes: number;
  bufferMinutes: number;
  minimumNoticeMinutes: number;
  maximumAdvanceDays: number;
  quoteValidityMinutes: number;
  proposalReplyMinutes: number;
  airportMarginMinutes: number;
}
const settingKeys = ["showAvailability", "slotMinutes", "bufferMinutes", "minimumNoticeMinutes", "maximumAdvanceDays", "quoteValidityMinutes", "proposalReplyMinutes", "airportMarginMinutes"] as const;

export async function customerSettings(db: Db): Promise<CustomerSettings & { revision: number }> {
  const current = await currentOperation(db);
  return { ...(Object.fromEntries(settingKeys.map((key) => [key, current[key]])) as unknown as CustomerSettings), revision: current.version };
}

/** Yeni değerler sonraki teklif ve onaylarda geçerlidir; verilmiş blok ve teklifler değişmez. */
export async function saveCustomerSettings(tx: Tx, actor: Actor, revision: number, input: CustomerSettings): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('operation-settings'))`;
  const { id: _id, version, createdAt: _createdAt, ...values } = await currentOperation(tx);
  if (version !== revision) throw new ApiError(412, "STALE");
  const created = await tx.operationSetting.create({ data: { ...values, ...input, version: version + 1, createdById: actor.id } });
  const changed = settingKeys.filter((key) => values[key] !== input[key]);
  await audit(tx, actor, { action: "operation.saved", targetType: "operation", targetId: created.id, before: Object.fromEntries(changed.map((key) => [key, values[key]])), after: Object.fromEntries(changed.map((key) => [key, input[key]])) });
  return created.id;
}

/** O günün uygun başlangıçları. ignoreBookingId: kendi tuttuğu zaman kendisine engel değildir. */
export async function startsOn(db: Db, drive: DriveBetween, date: string, job: Omit<Job, "start" | "end"> & { durationMs: number }, options: { ignoreBookingId?: string; earliest?: number; plan?: Plan } = {}): Promise<string[]> {
  const { slotMinutes } = await currentOperation(db);
  // Gün sınırı Amsterdam'a göredir; yaz saati geçişinde de doğru kalması için geniş alınıp süzülür.
  const noon = Date.parse(`${date}T12:00:00Z`);
  const [from, to] = [noon - 15 * 3_600_000, noon + 15 * 3_600_000];
  const plan = options.plan ?? (await loadPlan(db, drive, from, to, { bookingId: options.ignoreBookingId }));
  const starts = await freeStarts(plan, job, Math.max(from, options.earliest ?? 0, Date.now()), to, slotMinutes);
  return starts.map((at) => new Date(at).toISOString()).filter((at) => toLocal(at).date === date);
}

/** İstenen ana en yakın uygun saatler; gerekirse izleyen günlere bakar. */
export async function nearestStarts(db: Db, drive: DriveBetween, job: Job, count = 3, options: { ignoreBookingId?: string; earliest?: number } = {}): Promise<string[]> {
  const date = toLocal(new Date(job.start).toISOString()).date;
  const shape = { from: job.from, to: job.to, passengers: job.passengers, durationMs: job.end - job.start };
  const found: string[] = [];
  for (let ahead = 0; ahead <= 3 && found.length < count; ahead++) found.push(...(await startsOn(db, drive, addDays(date, ahead), shape, options)));
  const near = (at: string) => Math.abs(Date.parse(at) - job.start);
  return found.sort((a, b) => near(a) - near(b)).slice(0, count).sort();
}

/** Ritler birlikte sığıyor mu; yalnız müşteriye saat gösterimi açıkken başvuruyu da sınırlar (AC-09). */
export async function findConflicts(db: Db, drive: DriveBetween, jobs: Job[]): Promise<(Conflict & { ride: number })[]> {
  const results = await assessRides(await loadPlan(db, drive, ...spanOf(jobs)), jobs);
  return results.flatMap((result, ride) => result.conflicts.map((conflict) => ({ ...conflict, ride })));
}

/** Müşteri formunun sorusu. Gösterim kapalıyken takvim hiç okunmaz. */
export async function publicStarts(db: Db, { locations, route, drive }: { locations: LocationProvider; route: Router; drive: DriveBetween }, input: { points: string[]; date: string; passengers: number; locale: Locale }): Promise<{ visible: false } | { visible: true; starts: string[] }> {
  const { showAvailability, minimumNoticeMinutes } = await currentOperation(db);
  if (!showAvailability) return { visible: false };
  const points = await Promise.all(input.points.map((id) => findLocation(db, locations, id, input.locale)));
  if (!points.every((point) => point !== undefined)) throw new ApiError(422, "INVALID_INPUT", { field: "points" });
  const way = await route(points).catch(() => {
    throw new ApiError(503, "ROUTE_UNAVAILABLE");
  });
  if (!way) throw new ApiError(422, "ROUTE_NOT_FOUND");
  const job = { from: points[0]!, to: points.at(-1)!, passengers: input.passengers, durationMs: way.seconds * 1000 };
  return { visible: true, starts: await startsOn(db, drive, input.date, job, { earliest: Date.now() + minimumNoticeMinutes * 60_000 }) };
}
