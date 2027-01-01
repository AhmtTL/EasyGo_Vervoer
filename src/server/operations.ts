import type { Locale, Prisma } from "@/generated/prisma/client";
import type { CostRates } from "@/domain/costs";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;
type Reader = Pick<Tx, "costSetting" | "operationSetting">;
const serialize = (tx: Tx, name: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${name}))`;

/** Maliyetler sürümlenir; biten ritin maliyeti sonraki değişiklikten etkilenmez. */
export async function currentCosts(db: Reader): Promise<CostRates & { version: number }> {
  const current = await db.costSetting.findFirst({ where: { effectiveFrom: { lte: new Date() } }, orderBy: { version: "desc" } });
  return { version: current?.version ?? 0, perKmCents: current?.perKmCents ?? null, perHourCents: current?.perHourCents ?? null, extraPerRideCents: current?.extraPerRideCents ?? null };
}

export async function saveCosts(tx: Tx, actor: Actor, revision: number, input: CostRates): Promise<string> {
  await serialize(tx, "costs");
  const { version, ...before } = await currentCosts(tx);
  if (version !== revision) throw new ApiError(412, "STALE");
  const created = await tx.costSetting.create({ data: { ...input, version: version + 1, effectiveFrom: new Date(), createdById: actor.id } });
  await audit(tx, actor, { action: "costs.saved", targetType: "costs", targetId: created.id, before, after: { ...input } });
  return created.id;
}

export async function currentOperation(db: Reader) {
  return db.operationSetting.findFirstOrThrow({ orderBy: { version: "desc" } });
}

export async function setRegionReview(tx: Tx, actor: Actor, revision: number, reviewOutOfRegion: boolean): Promise<string> {
  await serialize(tx, "operation-settings");
  const { id, version, ...values } = await currentOperation(tx);
  if (version !== revision) throw new ApiError(412, "STALE");
  if (values.reviewOutOfRegion === reviewOutOfRegion) return id;
  const created = await tx.operationSetting.create({ data: { ...values, createdAt: undefined, reviewOutOfRegion, version: version + 1, createdById: actor.id } });
  await audit(tx, actor, { action: "operation.saved", targetType: "operation", targetId: created.id, before: { reviewOutOfRegion: values.reviewOutOfRegion }, after: { reviewOutOfRegion } });
  return created.id;
}

export async function listAreas(db: Db) {
  const areas = await db.serviceArea.findMany({ include: { settlements: { orderBy: { name: "asc" } } }, orderBy: [{ isBase: "desc" }, { isCore: "desc" }, { name: "asc" }] });
  return areas.map(({ id, name, isBase, isCore, active, revision, settlements }) => ({ id, name, isBase, isCore, active, revision, settlements: settlements.map(({ settlementCode, name: town }) => ({ code: settlementCode, name: town })) }));
}
export type AreaView = Awaited<ReturnType<typeof listAreas>>[number];

export interface AreaInput {
  name: string;
  isCore: boolean;
  active: boolean;
  settlements: { code: string; name: string }[];
}

/** id yoksa yeni bölge. Bölgeler yerleşim koduyla eşleşir; bir kod yalnız bir bölgeye ait olabilir. */
export async function saveArea(tx: Tx, actor: Actor, id: string | null, revision: number, { name, isCore, active, settlements }: AreaInput): Promise<string> {
  await serialize(tx, "areas");
  const current = id ? await tx.serviceArea.findUnique({ where: { id } }) : null;
  if (id && !current) throw new ApiError(404, "NOT_FOUND");
  if (current && current.revision !== revision) throw new ApiError(412, "STALE");
  if (await tx.serviceArea.findFirst({ where: { name: { equals: name, mode: "insensitive" }, NOT: { id: id ?? undefined } } })) throw new ApiError(409, "NAME_IN_USE", { field: "name" });
  const taken = await tx.serviceAreaSettlement.findFirst({ where: { settlementCode: { in: settlements.map((item) => item.code) }, ...(id && { NOT: { serviceAreaId: id } }) } });
  if (taken) throw new ApiError(409, "SETTLEMENT_IN_USE", { field: "settlements" });
  if (current?.isBase && (!active || !isCore)) throw new ApiError(409, "BASE_AREA", { field: active ? "isCore" : "active" });
  if (current && !active && (await tx.fixedRoute.findFirst({ where: { active: true, OR: [{ originAreaId: current.id }, { destinationAreaId: current.id }], pricingVersion: { OR: [{ status: "DRAFT" }, { id: { in: await liveVersions(tx) } }] } } }))) {
    throw new ApiError(409, "AREA_IN_USE", { field: "active" });
  }

  const area = current
    ? await tx.serviceArea.update({ where: { id: current.id }, data: { name, isCore, active, revision: { increment: 1 } } })
    : await tx.serviceArea.create({ data: { code: crypto.randomUUID(), name, isCore, active } });
  await tx.serviceAreaSettlement.deleteMany({ where: { serviceAreaId: area.id } });
  await tx.serviceAreaSettlement.createMany({ data: settlements.map((item) => ({ serviceAreaId: area.id, source: "BAG", settlementCode: item.code, name: item.name })) });
  await audit(tx, actor, { action: current ? "area.updated" : "area.created", targetType: "area", targetId: area.id, before: current ? { isCore: current.isCore, active: current.active } : undefined, after: { isCore, active } });
  return area.id;
}

/** Şu an etkin ve ileride başlayacak sürümler. */
async function liveVersions(tx: Tx): Promise<string[]> {
  const versions = await tx.pricingVersion.findMany({ where: { status: "PUBLISHED" }, select: { id: true, effectiveFrom: true }, orderBy: { effectiveFrom: "desc" } });
  const activeIndex = versions.findIndex((version) => version.effectiveFrom! <= new Date());
  return versions.slice(0, activeIndex + 1).map((version) => version.id);
}

const locales = ["NL", "EN", "TR"] as const;
type Texts<T> = Record<Locale, T>;
export async function listPlaces(db: Db) {
  const places = await db.popularPlace.findMany({ include: { translations: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return places.map(({ id, address, settlementCode, latitude, longitude, active, revision, translations }) => {
    const texts = <T>(read: (item: (typeof translations)[number] | undefined) => T) => Object.fromEntries(locales.map((locale) => [locale, read(translations.find((item) => item.locale === locale))])) as Texts<T>;
    return { id, address, settlementCode, latitude: latitude?.toNumber() ?? null, longitude: longitude?.toNumber() ?? null, active, revision, names: texts((item) => item?.name ?? ""), meetingPoints: texts((item) => item?.meetingPoint ?? null) };
  });
}
export type PlaceView = Awaited<ReturnType<typeof listPlaces>>[number];
export type PlaceInput = Omit<PlaceView, "id" | "revision">;

/** Koordinatı olmayan yer müşteriye gösterilmez. Koordinatı giren kişi konumu doğrulamış sayılır. */
export async function savePlace(tx: Tx, actor: Actor, id: string | null, revision: number, { names, meetingPoints, ...place }: PlaceInput): Promise<string> {
  await serialize(tx, "places");
  const current = id ? await tx.popularPlace.findUnique({ where: { id } }) : null;
  if (id && !current) throw new ApiError(404, "NOT_FOUND");
  if (current && current.revision !== revision) throw new ApiError(412, "STALE");
  const same = current && current.latitude?.toNumber() === place.latitude && current.longitude?.toNumber() === place.longitude;
  const verifiedAt = place.latitude === null ? null : same ? current.verifiedAt : new Date();
  const saved = current
    ? await tx.popularPlace.update({ where: { id: current.id }, data: { ...place, verifiedAt, revision: { increment: 1 } } })
    : await tx.popularPlace.create({ data: { ...place, verifiedAt, code: crypto.randomUUID(), source: "MANUAL", sortOrder: ((await tx.popularPlace.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1) + 1 } });
  for (const locale of locales) {
    const text = { name: names[locale], meetingPoint: meetingPoints[locale] };
    await tx.popularPlaceTranslation.upsert({ where: { popularPlaceId_locale: { popularPlaceId: saved.id, locale } }, create: { popularPlaceId: saved.id, locale, ...text }, update: text });
  }
  await audit(tx, actor, { action: current ? "place.updated" : "place.created", targetType: "place", targetId: saved.id, before: current ? { active: current.active } : undefined, after: { active: place.active } });
  return saved.id;
}

export async function movePlace(tx: Tx, actor: Actor, id: string, direction: "up" | "down"): Promise<string> {
  await serialize(tx, "places");
  const places = await tx.popularPlace.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const from = places.findIndex((place) => place.id === id);
  if (from < 0) throw new ApiError(404, "NOT_FOUND");
  const to = from + (direction === "up" ? -1 : 1);
  if (!places[to]) return id;
  [places[from], places[to]] = [places[to]!, places[from]!];
  for (const [sortOrder, place] of places.entries()) await tx.popularPlace.update({ where: { id: place.id }, data: { sortOrder } });
  await audit(tx, actor, { action: "place.moved", targetType: "place", targetId: id });
  return id;
}
