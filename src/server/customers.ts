import type { Locale, Prisma } from "@/generated/prisma/client";
import { normalizePhone } from "@/domain/contact";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";

export const PAGE_SIZE = 10;
const counted = ["CONFIRMED", "IN_PROGRESS", "COMPLETED"];

export async function listCustomers(db: Db, { search = "", page = 1 }: { search?: string; page?: number }) {
  const contains = { contains: search, mode: "insensitive" as const };
  const where: Prisma.CustomerWhereInput = { anonymizedAt: null, ...(search && { OR: [{ name: contains }, { email: contains }, { phone: contains }, ...(/^[\d+(]/.test(search) ? [{ phone: { contains: normalizePhone(search) } }] : [])] }) };
  const [total, customers] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { bookings: { select: { rides: { select: { status: true, pickupAt: true } } } } },
    }),
  ]);
  const now = new Date();
  return {
    total,
    rows: customers.map(({ id, name, phone, email, locale, bookings }) => {
      const rides = bookings.flatMap((booking) => booking.rides).filter((ride) => counted.includes(ride.status));
      const past = rides.map((ride) => ride.pickupAt).filter((at) => at <= now).sort((a, b) => b.getTime() - a.getTime());
      return { id, name, phone, email, locale, rides: rides.length, lastRideAt: past[0]?.toISOString() ?? null };
    }),
  };
}
export type CustomerRow = Awaited<ReturnType<typeof listCustomers>>["rows"][number];

export async function getCustomer(db: Db, id: string) {
  const customer = await db.customer.findFirst({
    where: { id, anonymizedAt: null },
    include: { bookings: { select: { ref: true, rides: { select: { id: true, status: true, pickupAt: true } } } } },
  });
  if (!customer) throw new ApiError(404, "NOT_FOUND");
  const { name, email, phone, companyName, locale, internalNote, revision, createdAt, bookings } = customer;
  const rides = bookings
    .flatMap((booking) => booking.rides.map((ride) => ({ id: ride.id, ref: booking.ref, status: ride.status, pickupAt: ride.pickupAt.toISOString() })))
    .sort((a, b) => b.pickupAt.localeCompare(a.pickupAt));
  return { id, name, email, phone, companyName, locale, internalNote, revision, createdAt: createdAt.toISOString(), rides };
}
export type CustomerDetail = Awaited<ReturnType<typeof getCustomer>>;

export interface CustomerInput {
  name: string;
  email: string;
  phone: string;
  companyName: string | null;
  locale: Locale;
  internalNote: string | null;
}

export async function createCustomer(tx: Prisma.TransactionClient, actor: Actor, input: CustomerInput): Promise<string> {
  const { id } = await tx.customer.create({ data: { ...input, email: input.email.toLowerCase() } });
  await audit(tx, actor, { action: "customer.created", targetType: "customer", targetId: id });
  return id;
}

/** Geçmişe yalnız değişen alan adları yazılır. Kabul edilmiş rezervasyonlardaki iletişim bilgisi değişmez. */
export async function updateCustomer(tx: Prisma.TransactionClient, actor: Actor, id: string, input: CustomerInput & { revision: number }): Promise<string> {
  await tx.$queryRaw`SELECT id FROM customers WHERE id = ${id}::uuid FOR UPDATE`;
  const current = await tx.customer.findFirst({ where: { id, anonymizedAt: null } });
  if (!current) throw new ApiError(404, "NOT_FOUND");
  const { revision, ...rest } = input;
  if (current.revision !== revision) throw new ApiError(412, "STALE");
  const data = { ...rest, email: rest.email.toLowerCase() };
  const fields = (Object.keys(data) as (keyof CustomerInput)[]).filter((key) => data[key] !== current[key]);
  if (fields.length === 0) return id;
  await tx.customer.update({ where: { id }, data: { ...data, revision: { increment: 1 } } });
  await audit(tx, actor, { action: "customer.updated", targetType: "customer", targetId: id, after: { fields } });
  return id;
}
