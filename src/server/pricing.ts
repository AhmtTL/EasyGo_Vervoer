import type { Prisma } from "@/generated/prisma/client";
import { addDays, resolveLocalTime, toLocal, today } from "@/domain/local-time";
import { findCollision, priceRide, versionAt, type PricedRide, type Tariff } from "@/domain/pricing";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;
type Reader = Pick<Db, "pricingVersion" | "serviceArea">;

const include = {
  fixedRoutes: { orderBy: { sortOrder: "asc" }, include: { originArea: { select: { name: true, isBase: true } }, destinationArea: { select: { name: true, isBase: true } } } },
  holidays: { orderBy: { date: "asc" } },
  createdBy: { select: { name: true } },
  publishedBy: { select: { name: true } },
} satisfies Prisma.PricingVersionInclude;
type Loaded = Prisma.PricingVersionGetPayload<{ include: typeof include }>;
type LoadedRoute = Loaded["fixedRoutes"][number];

const dateOf = (at: Date) => toLocal(at.toISOString()).date;
/** Amsterdam gün başlangıcı; gece yarısı yaz saati geçişinde atlanmaz. */
const startOfDay = (date: string, field: string) => {
  const result = resolveLocalTime(date, "00:00");
  if (result.kind !== "valid") throw new ApiError(422, "INVALID_INPUT", { field });
  return new Date(result.instant);
};
const isInside = (route: { originAreaId: string; destinationAreaId: string; originArea: { isBase: boolean } }) => route.originAreaId === route.destinationAreaId && route.originArea.isBase;

const pricing = ({
  perKmCents, minimumCents, startEnabled, startCents, perMinuteEnabled, perMinuteCents, perStopEnabled, perStopCents, waitingEnabled, waitingPerMinuteCents,
  nightEnabled, nightMultiplierBps, nightStartMinute, nightEndMinute, weekendEnabled, weekendMultiplierBps, holidayEnabled, holidayMultiplierBps,
  outOfRegionEnabled, outOfRegionCents, emptyDriveEnabled, emptyDrivePerKmCents, returnDiscountEnabled, returnDiscountBps,
}: Omit<Tariff, "holidays" | "fixedRoutes" | "vatBps">) => ({
  perKmCents, minimumCents, startEnabled, startCents, perMinuteEnabled, perMinuteCents, perStopEnabled, perStopCents, waitingEnabled, waitingPerMinuteCents,
  nightEnabled, nightMultiplierBps, nightStartMinute, nightEndMinute, weekendEnabled, weekendMultiplierBps, holidayEnabled, holidayMultiplierBps,
  outOfRegionEnabled, outOfRegionCents, emptyDriveEnabled, emptyDrivePerKmCents, returnDiscountEnabled, returnDiscountBps,
});

const routeView = (route: LoadedRoute) => ({
  id: route.id,
  originAreaId: route.originAreaId,
  destinationAreaId: route.destinationAreaId,
  origin: route.originArea.name,
  destination: route.destinationArea.name,
  inside: isInside(route),
  direction: route.direction,
  vehicleClass: route.vehicleClass,
  priceCents: route.priceCents,
  active: route.active,
  validFrom: route.validFrom && dateOf(route.validFrom),
  /** Son geçerli gün; kayıttaki bitiş anı hariçtir. */
  validTo: route.validUntil && dateOf(new Date(route.validUntil.getTime() - 1)),
});
export type RouteView = ReturnType<typeof routeView>;

const versionView = (version: Loaded) => ({
  id: version.id,
  number: version.number,
  draft: version.status === "DRAFT",
  revision: version.revision,
  effectiveDate: version.effectiveFrom && dateOf(version.effectiveFrom),
  by: (version.publishedBy ?? version.createdBy)?.name ?? null,
  vatBps: version.vatBps,
  ...pricing(version),
  insideBaseCents: version.fixedRoutes.find((route) => isInside(route) && route.active)?.priceCents ?? null,
  routes: version.fixedRoutes.map(routeView),
  holidays: version.holidays.map(({ date, name, active }) => ({ date: date.toISOString().slice(0, 10), name, active })),
});
export type TariffView = ReturnType<typeof versionView>;

/** Veritabanı kaydını saf hesap modeline çevirir. */
export const toTariff = (version: Loaded): Tariff => ({
  ...pricing(version),
  vatBps: version.vatBps,
  holidays: version.holidays.filter((day) => day.active).map((day) => day.date.toISOString().slice(0, 10)),
  fixedRoutes: version.fixedRoutes.map((route) => ({ ...route, validFrom: route.validFrom?.toISOString() ?? null, validUntil: route.validUntil?.toISOString() ?? null })),
});

const published = (db: Reader) => db.pricingVersion.findMany({ where: { status: "PUBLISHED" }, include });

/** Alış anına göre geçerli tarife; teklif sunucuda yalnız buradan hesaplanır. */
export async function tariffAt(db: Reader, at: Date): Promise<{ id: string; number: number; tariff: Tariff }> {
  const version = versionAt(await published(db), at);
  if (!version) throw new ApiError(409, "NO_TARIFF");
  return { id: version.id, number: version.number, tariff: toTariff(version) };
}

export type VersionState = "draft" | "planned" | "active" | "old";
export async function listTariffs(db: Db) {
  const versions = await db.pricingVersion.findMany({ include, orderBy: { number: "desc" } });
  const now = new Date();
  const active = versionAt(versions.filter((version) => version.status === "PUBLISHED"), now);
  const state = (version: Loaded): VersionState => (version.status === "DRAFT" ? "draft" : version.id === active?.id ? "active" : version.effectiveFrom! > now ? "planned" : "old");
  const views = versions.map((version) => ({ ...versionView(version), state: state(version) }));
  return {
    versions: views,
    active: views.find((version) => version.state === "active"),
    draft: views.find((version) => version.state === "draft"),
  };
}
export type TariffVersion = Awaited<ReturnType<typeof listTariffs>>["versions"][number];

/** Taslak, yayın ve rota yazmaları aynı sıraya girer; aynı anda tek taslak bulunur. */
const lock = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('pricing'))`;

async function newDraft(tx: Tx, actor: Actor): Promise<Loaded> {
  // Yeni sürüm en geç başlayan yayımlanmış sürümden türer; planlanmış değişiklik kaybolmaz.
  const source = await tx.pricingVersion.findFirstOrThrow({ where: { status: "PUBLISHED" }, orderBy: { effectiveFrom: "desc" }, include });
  const last = await tx.pricingVersion.aggregate({ _max: { number: true } });
  const draft = await tx.pricingVersion.create({
    data: {
      number: last._max.number! + 1,
      vatBps: source.vatBps,
      ...pricing(source),
      createdById: actor.id,
      fixedRoutes: {
        create: source.fixedRoutes.map(({ originAreaId, destinationAreaId, direction, vehicleClass, priceCents, active, validFrom, validUntil, sortOrder }) => ({ originAreaId, destinationAreaId, direction, vehicleClass, priceCents, active, validFrom, validUntil, sortOrder })),
      },
      holidays: { create: source.holidays.map(({ date, name, active }) => ({ date, name, active })) },
    },
    include,
  });
  await audit(tx, actor, { action: "pricing.draft_created", targetType: "pricing", targetId: draft.id });
  return draft;
}
const openDraft = (tx: Tx) => tx.pricingVersion.findFirst({ where: { status: "DRAFT" }, include });

export async function createDraft(tx: Tx, actor: Actor): Promise<string> {
  await lock(tx);
  return ((await openDraft(tx)) ?? (await newDraft(tx, actor))).id;
}

async function draftFor(tx: Tx, id: string, revision: number): Promise<Loaded> {
  await lock(tx);
  const version = await tx.pricingVersion.findUnique({ where: { id }, include });
  if (!version) throw new ApiError(404, "NOT_FOUND");
  if (version.status !== "DRAFT") throw new ApiError(409, "VERSION_PUBLISHED");
  if (version.revision !== revision) throw new ApiError(412, "STALE");
  return version;
}
const bump = (tx: Tx, id: string) => tx.pricingVersion.update({ where: { id }, data: { revision: { increment: 1 } } });

export type TariffInput = Omit<Tariff, "holidays" | "fixedRoutes" | "vatBps"> & { insideBaseCents: number | null; effectiveDate: string };
export async function saveDraft(tx: Tx, actor: Actor, id: string, revision: number, input: TariffInput): Promise<string> {
  const draft = await draftFor(tx, id, revision);
  if (input.effectiveDate < today()) throw new ApiError(422, "DATE_PAST", { field: "effectiveDate" });
  const values = pricing(input);
  await tx.pricingVersion.update({ where: { id }, data: { ...values, effectiveFrom: startOfDay(input.effectiveDate, "effectiveDate"), revision: { increment: 1 } } });
  const inside = draft.fixedRoutes.find(isInside);
  if (inside) await tx.fixedRoute.update({ where: { id: inside.id }, data: { priceCents: input.insideBaseCents, active: input.insideBaseCents !== null } });
  await audit(tx, actor, { action: "pricing.draft_saved", targetType: "pricing", targetId: id, before: pricing(draft), after: values });
  return id;
}

export async function deleteDraft(tx: Tx, actor: Actor, id: string, revision: number): Promise<string> {
  const draft = await draftFor(tx, id, revision);
  await audit(tx, actor, { action: "pricing.draft_deleted", targetType: "pricing", targetId: id, before: { number: draft.number } });
  await tx.fixedRoute.deleteMany({ where: { pricingVersionId: id } });
  await tx.tariffHoliday.deleteMany({ where: { pricingVersionId: id } });
  await tx.pricingVersion.delete({ where: { id } });
  return id;
}

/** Yayımlanmış sürüm değiştirilmez: oradan açılan düzenleme taslağa kopyalanır. Açık taslak varken eski sayfa yazamaz. */
async function editable(tx: Tx, actor: Actor, versionId: string, revision: number): Promise<{ source: Loaded; draft: Loaded }> {
  await lock(tx);
  const source = await tx.pricingVersion.findUnique({ where: { id: versionId }, include });
  if (!source) throw new ApiError(404, "NOT_FOUND");
  if (source.revision !== revision) throw new ApiError(412, "STALE");
  if (source.status === "DRAFT") return { source, draft: source };
  const latest = await tx.pricingVersion.findFirst({ where: { status: "PUBLISHED" }, orderBy: { effectiveFrom: "desc" }, select: { id: true } });
  if (latest?.id !== source.id || (await openDraft(tx))) throw new ApiError(412, "STALE");
  return { source, draft: await newDraft(tx, actor) };
}

export interface RouteInput {
  originAreaId: string;
  destinationAreaId: string;
  direction: "ONE_WAY" | "BOTH";
  priceCents: number | null;
  active: boolean;
  validFrom: string | null;
  validTo: string | null;
}
type RouteTarget = { versionId: string } | { routeId: string };

/** routeId yoksa yeni rota eklenir. Rota her durumda taslakta kalır, fiyatı yayınla geçerli olur. */
export async function saveRoute(tx: Tx, actor: Actor, target: RouteTarget, revision: number, input: RouteInput): Promise<string> {
  await lock(tx);
  const existing = "routeId" in target ? await tx.fixedRoute.findUnique({ where: { id: target.routeId } }) : null;
  if ("routeId" in target && !existing) throw new ApiError(404, "NOT_FOUND");
  const { draft } = await editable(tx, actor, existing?.pricingVersionId ?? (target as { versionId: string }).versionId, revision);
  const current = existing && draft.fixedRoutes.find((route) => route.sortOrder === existing.sortOrder);
  if (existing && !current) throw new ApiError(412, "STALE");

  const areas = await tx.serviceArea.findMany({ where: { id: { in: [input.originAreaId, input.destinationAreaId] } }, select: { id: true, isBase: true } });
  for (const field of ["originAreaId", "destinationAreaId"] as const) if (!areas.some((area) => area.id === input[field])) throw new ApiError(422, "INVALID_INPUT", { field });

  const data = {
    originAreaId: input.originAreaId,
    destinationAreaId: input.destinationAreaId,
    direction: input.direction,
    priceCents: input.priceCents,
    // Boş fiyat ücretsiz demek değildir; rota normal tarifeye döner.
    active: input.active && input.priceCents !== null,
    validFrom: input.validFrom ? startOfDay(input.validFrom, "validFrom") : null,
    validUntil: input.validTo ? startOfDay(addDays(input.validTo, 1), "validTo") : null,
  };
  const iso = (route: typeof data & { vehicleClass: string }) => ({ ...route, validFrom: route.validFrom?.toISOString() ?? null, validUntil: route.validUntil?.toISOString() ?? null });
  const vehicleClass = current?.vehicleClass ?? "STANDARD";
  for (const other of draft.fixedRoutes) {
    if (other.id !== current?.id && findCollision([iso({ ...data, vehicleClass }), iso(other)])) throw new ApiError(409, "ROUTE_OVERLAP", { field: "validTo", route: collisionView(other) });
  }

  const id = current
    ? (await tx.fixedRoute.update({ where: { id: current.id }, data })).id
    : (await tx.fixedRoute.create({ data: { ...data, pricingVersionId: draft.id, sortOrder: Math.max(-1, ...draft.fixedRoutes.map((route) => route.sortOrder)) + 1 } })).id;
  await bump(tx, draft.id);
  await audit(tx, actor, {
    action: "pricing.route_saved",
    targetType: "pricing",
    targetId: draft.id,
    before: current ? { priceCents: current.priceCents, active: current.active } : undefined,
    after: { priceCents: data.priceCents, active: data.active },
  });
  return id;
}

const collisionView = (route: LoadedRoute) => {
  const { id, origin, destination, priceCents, validFrom, validTo } = routeView(route);
  return { id, label: `${origin} → ${destination}`, priceCents, from: validFrom, to: validTo };
};

export async function saveHolidays(tx: Tx, actor: Actor, versionId: string, revision: number, holidays: { date: string; name: string; active: boolean }[]): Promise<string> {
  const { draft } = await editable(tx, actor, versionId, revision);
  await tx.tariffHoliday.deleteMany({ where: { pricingVersionId: draft.id } });
  await tx.tariffHoliday.createMany({ data: holidays.map(({ date, name, active }) => ({ pricingVersionId: draft.id, date: new Date(date), name, active })) });
  await bump(tx, draft.id);
  await audit(tx, actor, { action: "pricing.holidays_saved", targetType: "pricing", targetId: draft.id });
  return draft.id;
}

/** Yalnız Owner. Bütün sürüm birlikte denetlenir; hata varsa hiçbir şey yayımlanmaz ve geçerli sürüm korunur. */
export async function publishDraft(tx: Tx, actor: Actor, id: string, revision: number): Promise<string> {
  const draft = await draftFor(tx, id, revision);
  if (!draft.effectiveFrom) throw new ApiError(422, "DATE_REQUIRED", { field: "effectiveDate" });
  const now = new Date();
  const date = dateOf(draft.effectiveFrom);
  if (date < dateOf(now)) throw new ApiError(422, "DATE_PAST", { field: "effectiveDate" });
  const effectiveFrom = draft.effectiveFrom < now ? now : draft.effectiveFrom;
  const collision = findCollision(toTariff(draft).fixedRoutes);
  if (collision) throw new ApiError(409, "ROUTE_OVERLAP", { route: collisionView(draft.fixedRoutes.find((route) => route.id === collision[1].id)!) });
  if (await tx.pricingVersion.findFirst({ where: { status: "PUBLISHED", effectiveFrom } })) throw new ApiError(409, "DATE_TAKEN", { field: "effectiveDate" });

  const before = versionAt(await published(tx as unknown as Reader), effectiveFrom);
  await tx.pricingVersion.update({ where: { id }, data: { status: "PUBLISHED", effectiveFrom, publishedAt: now, publishedById: actor.id, revision: { increment: 1 } } });
  await audit(tx, actor, { action: "pricing.published", targetType: "pricing", targetId: id, before: before && pricing(before), after: pricing(draft) });
  return id;
}

export interface PreviewInput {
  metres: number;
  minutes: number;
  pickupDate: string;
  pickupTime: string;
  originAreaId: string | null;
  destinationAreaId: string | null;
}

/** Kaydetmez. Etkin sürüm ile taslağı aynı girdiyle ve müşteriye uygulanacak aynı hesapla karşılaştırır. */
export async function previewPrices(db: Db, input: PreviewInput) {
  const resolved = resolveLocalTime(input.pickupDate, input.pickupTime);
  if (resolved.kind === "gap" || resolved.kind === "invalid") throw new ApiError(422, "INVALID_INPUT", { field: "pickupTime" });
  const pickupAt = resolved.kind === "valid" ? resolved.instant : resolved.first;
  const versions = await db.pricingVersion.findMany({ include });
  const active = versionAt(versions.filter((version) => version.status === "PUBLISHED"), new Date());
  const draft = versions.find((version) => version.status === "DRAFT");
  const areas = await db.serviceArea.findMany({ select: { id: true, name: true, isBase: true, isCore: true } });
  const base = areas.find((area) => area.isBase);
  const daytime = resolveLocalTime(input.pickupDate, "12:00");
  const noon = daytime.kind === "valid" ? daytime.instant : pickupAt;

  const origin = areas.find((area) => area.id === input.originAreaId);
  const ride: PricedRide = {
    metres: input.metres,
    seconds: input.minutes * 60,
    pickupAt,
    originAreaIds: origin ? [origin.id] : [],
    destinationAreaIds: input.destinationAreaId ? [input.destinationAreaId] : [],
    outOfRegion: !origin?.isCore,
  };
  const utrecht = areas.find((area) => area.isCore && !area.isBase);
  const at = (km: number, minutes: number, destination?: string) => ({ metres: km * 1000, seconds: minutes * 60, pickupAt: noon, originAreaIds: base ? [base.id] : [], destinationAreaIds: destination ? [destination] : [] });
  const examples: [string, PricedRide, string?][] = [
    ["short", at(2, 6)],
    ["other", at(5, 10)],
    ["inside", at(5, 10, base?.id), base?.name],
    ["region", at(20, 30, utrecht?.id), `${base?.name} → ${utrecht?.name}`],
  ];
  const run = (version: Loaded | undefined) => {
    if (!version) return null;
    const tariff = toTariff(version);
    const { nightEnabled, weekendEnabled, holidayEnabled } = tariff;
    return { number: version.number, perKmCents: tariff.perKmCents, vatBps: tariff.vatBps, anyFactor: nightEnabled || weekendEnabled || holidayEnabled, result: priceRide(tariff, ride), examples: examples.map(([, example]) => priceRide(tariff, example).grossCents) };
  };
  return { metres: input.metres, examples: examples.map(([key, , label]) => ({ key, label: label ?? "" })), active: run(active), draft: run(draft) };
}
export type PricePreview = Awaited<ReturnType<typeof previewPrices>>;

/** Rota ve tatil ekranlarının gösterdiği sürüm: açık taslak, yoksa yeni taslağın türeyeceği sürüm. */
export async function editableTariff(db: Db): Promise<TariffView | undefined> {
  const version =
    (await db.pricingVersion.findFirst({ where: { status: "DRAFT" }, include })) ?? (await db.pricingVersion.findFirst({ where: { status: "PUBLISHED" }, orderBy: { effectiveFrom: "desc" }, include }));
  return version ? versionView(version) : undefined;
}
