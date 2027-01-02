import type { Prisma, ResourceType, VehicleStatus } from "@/generated/prisma/client";
import { addDays, resolveLocalTime, toLocal, today } from "@/domain/local-time";
import { instantOf } from "@/domain/planning";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;

const midnight = (date: string) => {
  const result = resolveLocalTime(date, "00:00");
  if (result.kind !== "valid") throw new ApiError(400, "INVALID_INPUT", { field: "date" });
  return new Date(result.instant);
};

/** Atama, kapanış ve durum değişikliği aynı kaynak satırında sıraya girer. */
export const lockResource = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM resources WHERE id = ${id}::uuid FOR UPDATE`;

export interface AffectedRide {
  id: string;
  ref: string;
  pickupAt: string;
  from: string;
  to: string;
  passengers: number;
}

/** Kaynağa bağlı, henüz bitmemiş ve verilen aralığa değen işler. */
export async function openRides(tx: Tx, resourceId: string, from: Date, to?: Date): Promise<AffectedRide[]> {
  const rides = await tx.ride.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] },
      OR: [
        { assignments: { some: { endedAt: null, OR: [{ vehicle: { resourceId } }, { driver: { resourceId } }] } } },
        { blocks: { some: { active: true, resourceId } } },
      ],
    },
    include: {
      booking: { select: { ref: true } },
      acceptedQuoteRide: { select: { seconds: true, passengers: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } },
      blocks: { where: { active: true, resourceId }, select: { startsAt: true, endsAt: true } },
    },
    orderBy: { pickupAt: "asc" },
  });
  return rides
    .filter((ride) => {
      const spans = [...ride.blocks, { startsAt: ride.pickupAt, endsAt: new Date(ride.pickupAt.getTime() + ride.acceptedQuoteRide.seconds * 1000) }];
      return ride.status === "IN_PROGRESS" || spans.some((span) => span.endsAt > from && (!to || span.startsAt < to));
    })
    .map(({ id, booking, pickupAt, acceptedQuoteRide: { stops, passengers } }) => ({
      id,
      ref: booking.ref,
      pickupAt: pickupAt.toISOString(),
      from: stops[0]?.label ?? "",
      to: stops.at(-1)?.label ?? "",
      passengers,
    }));
}

const include = () => {
  const now = new Date();
  const date = today();
  const assigned = { where: { ride: { pickupAt: { gte: midnight(date), lt: midnight(addDays(date, 1)) }, status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] as const } }, endedAt: null } };
  return {
    vehicle: { include: { _count: { select: { assignments: { where: { ...assigned.where, ride: { ...assigned.where.ride, status: { in: [...assigned.where.ride.status.in] } } } } } } } },
    driver: { include: { _count: { select: { assignments: { where: { ...assigned.where, ride: { ...assigned.where.ride, status: { in: [...assigned.where.ride.status.in] } } } } } } } },
    blocks: { where: { active: true, endsAt: { gt: now }, type: { in: ["CONFIRMED", "CLOSED"] } }, orderBy: { startsAt: "asc" } },
  } satisfies Prisma.ResourceInclude;
};
type Loaded = Prisma.ResourceGetPayload<{ include: ReturnType<typeof include> }>;

function view({ id, type, vehicle, driver, blocks }: Loaded) {
  const now = new Date();
  const current = blocks.find((block) => block.startsAt <= now);
  const active = vehicle ? vehicle.status === "ACTIVE" : driver!.active;
  return {
    id,
    type,
    name: (vehicle ?? driver)!.name,
    revision: (vehicle ?? driver)!.revision,
    ridesToday: (vehicle ?? driver)!._count.assignments,
    now: !active ? ("inactive" as const) : !current ? ("free" as const) : current.type === "CLOSED" ? ("closed" as const) : ("busy" as const),
    active,
    phone: driver?.phone ?? null,
    hasAccount: Boolean(driver?.userId),
    licensePlate: vehicle?.licensePlate ?? null,
    passengerCapacity: vehicle?.passengerCapacity ?? null,
    status: vehicle?.status ?? null,
    statusNote: vehicle?.statusNote ?? null,
    baseLabel: vehicle?.baseLatitude ? vehicle.baseLabel : null,
    closures: blocks
      .filter((block) => block.type === "CLOSED")
      // Bitiş anı hariçtir; son kapalı gün bir önceki andır.
      .map((block) => ({ id: block.id, from: toLocal(block.startsAt.toISOString()).date, to: toLocal(new Date(block.endsAt.getTime() - 1).toISOString()).date, reason: block.reason })),
  };
}
export type ResourceView = ReturnType<typeof view>;

export async function listResources(db: Db, type?: ResourceType): Promise<ResourceView[]> {
  return (await db.resource.findMany({ where: { type }, include: include(), orderBy: { createdAt: "asc" } })).map(view);
}

export async function getResource(db: Db, id: string, type?: ResourceType): Promise<ResourceView> {
  const resource = await db.resource.findFirst({ where: { id, type }, include: include() });
  if (!resource) throw new ApiError(404, "NOT_FOUND");
  return view(resource);
}

export interface DriverInput {
  type: "DRIVER";
  name: string;
  phone: string | null;
  active: boolean;
}
export interface VehicleInput {
  type: "VEHICLE";
  name: string;
  licensePlate: string | null;
  passengerCapacity: number;
  status: VehicleStatus;
  statusNote: string | null;
}
export type ResourceInput = DriverInput | VehicleInput;

const digits = (value: string | null) => (value ?? "").replace(/\D/g, "").replace(/^0031|^31|^0/, "");

async function rejectTakenPlate(tx: Tx, plate: string | null, exceptId?: string) {
  if (!plate) return;
  const taken = await tx.vehicle.findUnique({ where: { licensePlate: plate }, select: { resourceId: true } });
  if (taken && taken.resourceId !== exceptId) throw new ApiError(409, "PLATE_IN_USE", { field: "licensePlate" });
}

/** Tek işlemde bir kaynak ve bir kayıt. Giriş hesabı oluşturmaz. */
export async function createResource(tx: Tx, actor: Actor, input: ResourceInput, allowDuplicate: boolean): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`resource:${input.type}`}))`;
  if (input.type === "DRIVER" && !allowDuplicate) {
    const drivers = await tx.driver.findMany({ select: { resourceId: true, name: true, phone: true } });
    const matches = drivers.filter((driver) => driver.name.toLowerCase() === input.name.toLowerCase() || (digits(input.phone) !== "" && digits(driver.phone) === digits(input.phone)));
    if (matches.length) throw new ApiError(409, "POSSIBLE_DUPLICATE", { matches: matches.map(({ resourceId, name }) => ({ id: resourceId, name })) });
  }
  const { id } = await tx.resource.create({ data: { type: input.type } });
  if (input.type === "DRIVER") {
    const { name, phone, active } = input;
    await tx.driver.create({ data: { resourceId: id, name, phone, active } });
  } else {
    await rejectTakenPlate(tx, input.licensePlate);
    const { name, licensePlate, passengerCapacity, status, statusNote } = input;
    await tx.vehicle.create({ data: { resourceId: id, name, licensePlate, passengerCapacity, status, statusNote } });
  }
  await audit(tx, actor, { action: `${input.type.toLowerCase()}.created`, targetType: input.type === "DRIVER" ? "driver" : "vehicle", targetId: id });
  return id;
}

/** Kapatma ve kapasite düşürme, bağlı işler çözülmeden yapılmaz; hiçbir iş sessizce kaybolmaz. */
export async function updateResource(tx: Tx, actor: Actor, id: string, input: ResourceInput & { revision: number }): Promise<string> {
  await lockResource(tx, id);
  const resource = await tx.resource.findFirst({ where: { id, type: input.type }, include: { vehicle: true, driver: true } });
  if (!resource) throw new ApiError(404, "NOT_FOUND");
  const current = (resource.vehicle ?? resource.driver)!;
  if (current.revision !== input.revision) throw new ApiError(412, "STALE");

  const wasActive = resource.vehicle ? resource.vehicle.status === "ACTIVE" : resource.driver!.active;
  const staysActive = input.type === "VEHICLE" ? input.status === "ACTIVE" : input.active;
  const rides = await openRides(tx, id, new Date());
  if (wasActive && !staysActive && rides.length) throw new ApiError(409, "OPEN_RIDES", { rides });

  const bump = { revision: { increment: 1 } };
  if (input.type === "VEHICLE") {
    const tooSmall = rides.filter((ride) => ride.passengers > input.passengerCapacity);
    if (tooSmall.length) throw new ApiError(409, "CAPACITY_IN_USE", { field: "passengerCapacity", rides: tooSmall });
    await rejectTakenPlate(tx, input.licensePlate, id);
    const { name, licensePlate, passengerCapacity, status, statusNote } = input;
    await tx.vehicle.update({ where: { resourceId: id }, data: { name, licensePlate, passengerCapacity, status, statusNote, ...bump } });
    const before = resource.vehicle!;
    await audit(tx, actor, {
      action: "vehicle.updated",
      targetType: "vehicle",
      targetId: id,
      before: { status: before.status, passengerCapacity: before.passengerCapacity },
      after: { status, passengerCapacity },
      reason: statusNote ?? undefined,
    });
  } else {
    const { name, phone, active } = input;
    await tx.driver.update({ where: { resourceId: id }, data: { name, phone, active, ...bump } });
    await audit(tx, actor, { action: "driver.updated", targetType: "driver", targetId: id, before: { active: resource.driver!.active }, after: { active } });
  }
  return id;
}

/** Boş sürüş bu noktadan hesaplanır. Nokta sağlayıcıdan doğrulanmış gelir. */
export async function setBase(tx: Tx, actor: Actor, id: string, base: { label: string; latitude: number; longitude: number; settlementCode: string | null }): Promise<string> {
  await lockResource(tx, id);
  const vehicle = await tx.vehicle.findUnique({ where: { resourceId: id }, select: { baseLabel: true } });
  if (!vehicle) throw new ApiError(404, "NOT_FOUND");
  const area = base.settlementCode ? await tx.serviceAreaSettlement.findFirst({ where: { settlementCode: base.settlementCode }, select: { serviceAreaId: true } }) : null;
  await tx.vehicle.update({ where: { resourceId: id }, data: { baseLabel: base.label, baseLatitude: base.latitude, baseLongitude: base.longitude, baseAreaId: area?.serviceAreaId ?? null } });
  await audit(tx, actor, { action: "vehicle.updated", targetType: "vehicle", targetId: id, before: { base: vehicle.baseLabel ?? "–" }, after: { base: base.label } });
  return id;
}

/** Bakım veya izin için kaynağı tam günlerle kapatır. Aynı aralıktaki işler önce çözülmelidir. */
export interface ClosureInput {
  /** null: bütün araç ve şoförler. */
  resourceId: string | null;
  dateFrom: string;
  dateTo: string;
  /** Yalnız tek günde; boşsa gün tam kapanır. */
  startMinute?: number | null;
  endMinute?: number | null;
  reason: string;
}
export async function closeResource(tx: Tx, actor: Actor, input: ClosureInput): Promise<string> {
  const ids = input.resourceId ? [input.resourceId] : (await tx.resource.findMany({ select: { id: true } })).map((item) => item.id).sort();
  let last = "";
  for (const resourceId of ids) last = await closeOne(tx, actor, { ...input, resourceId });
  return last;
}

async function closeOne(tx: Tx, actor: Actor, input: ClosureInput & { resourceId: string }): Promise<string> {
  const { resourceId, dateFrom, dateTo, startMinute, endMinute, reason } = input;
  const now = new Date();
  const endsAt = endMinute == null ? midnight(addDays(dateTo, 1)) : new Date(instantOf(dateTo, endMinute, "end"));
  const opening = startMinute == null ? midnight(dateFrom) : new Date(instantOf(dateFrom, startMinute, "start"));
  const startsAt = opening > now ? opening : now;
  if (dateTo < dateFrom || endsAt <= now) throw new ApiError(422, "INVALID_PERIOD", { field: "dateTo" });

  await lockResource(tx, resourceId);
  if (!(await tx.resource.findUnique({ where: { id: resourceId } }))) throw new ApiError(404, "NOT_FOUND");
  const rides = await openRides(tx, resourceId, startsAt, endsAt);
  if (rides.length) throw new ApiError(409, "OPEN_RIDES", { rides });
  const overlap = await tx.block.findFirst({ where: { resourceId, active: true, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } });
  if (overlap) throw new ApiError(409, "ALREADY_CLOSED");

  const block = await tx.block.create({ data: { resourceId, type: "CLOSED", startsAt, endsAt, reason, createdById: actor.id } });
  await audit(tx, actor, { action: "block.created", targetType: "block", targetId: resourceId, after: { from: dateFrom, to: dateTo }, reason });
  return block.id;
}

export async function reopenResource(tx: Tx, actor: Actor, blockId: string): Promise<string> {
  const block = await tx.block.findFirst({ where: { id: blockId, type: "CLOSED" } });
  if (!block) throw new ApiError(404, "NOT_FOUND");
  await lockResource(tx, block.resourceId);
  const { count } = await tx.block.updateMany({ where: { id: blockId, active: true }, data: { active: false, releasedAt: new Date() } });
  if (count) await audit(tx, actor, { action: "block.released", targetType: "block", targetId: block.resourceId });
  return blockId;
}
