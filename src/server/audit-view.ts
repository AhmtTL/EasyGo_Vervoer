import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db";

export const auditGroups = { rights: ["user", "invitation"], resources: ["driver", "vehicle", "block"], rides: ["booking", "availability"], finance: ["payment", "day"], customers: ["customer"], fares: ["pricing", "policy", "costs"], region: ["area", "place", "operation"] } as const;
export type AuditGroup = keyof typeof auditGroups;
export const AUDIT_PAGE_SIZE = 10;
const DAYS = 30;

/** Hedef adları okunurken bulunur; kayda kopyalanmadığı için gizlilik silmesinden sonra geçmişte kalmaz. */
export async function listAudit(db: Db, { search = "", group, page = 1 }: { search?: string; group?: AuditGroup; page?: number }) {
  const where: Prisma.AuditLogWhereInput = { createdAt: { gte: new Date(Date.now() - DAYS * 86_400_000) }, ...(group && { targetType: { in: [...auditGroups[group]] } }) };
  if (search) {
    const name = { contains: search, mode: "insensitive" as const };
    const [users, drivers, vehicles, customers] = await Promise.all([
      db.user.findMany({ where: { name }, select: { id: true } }),
      db.driver.findMany({ where: { name }, select: { resourceId: true } }),
      db.vehicle.findMany({ where: { name }, select: { resourceId: true } }),
      db.customer.findMany({ where: { name, anonymizedAt: null }, select: { id: true } }),
    ]);
    const ids = [...users, ...customers].map((item) => item.id).concat([...drivers, ...vehicles].map((item) => item.resourceId));
    where.OR = [{ actorLabel: name }, { targetId: { in: ids } }];
  }
  const [total, entries] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * AUDIT_PAGE_SIZE, take: AUDIT_PAGE_SIZE }),
  ]);

  const ids = entries.map((entry) => entry.targetId).filter((id) => id !== null);
  const [users, invitations, drivers, vehicles, customers, pricing, policies, costs, areas, places, bookings] = await Promise.all([
    db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    db.staffInvitation.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } }),
    db.driver.findMany({ where: { resourceId: { in: ids } }, select: { resourceId: true, name: true } }),
    db.vehicle.findMany({ where: { resourceId: { in: ids } }, select: { resourceId: true, name: true } }),
    db.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    db.pricingVersion.findMany({ where: { id: { in: ids } }, select: { id: true, number: true } }),
    db.policyVersion.findMany({ where: { id: { in: ids } }, select: { id: true, number: true } }),
    db.costSetting.findMany({ where: { id: { in: ids } }, select: { id: true, version: true } }),
    db.serviceArea.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
    db.popularPlace.findMany({ where: { id: { in: ids } }, select: { id: true, address: true } }),
    db.booking.findMany({ where: { id: { in: ids } }, select: { id: true, ref: true } }),
  ]);
  const names = new Map<string, string>([
    ...[...users, ...customers, ...areas].map((item) => [item.id, item.name] as const),
    ...[...pricing, ...policies].map((item) => [item.id, `v${item.number}`] as const),
    ...costs.map((item) => [item.id, `v${item.version}`] as const),
    ...places.map((item) => [item.id, item.address] as const),
    ...bookings.map((item) => [item.id, item.ref] as const),
    ...invitations.map((item) => [item.id, item.email] as const),
    ...[...drivers, ...vehicles].map((item) => [item.resourceId, item.name] as const),
  ]);
  const values = (json: Prisma.JsonValue) => (json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, string | number | boolean | string[]>) : {});
  return {
    total,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    rows: entries.map((entry) => {
      const [before, after] = [values(entry.before), values(entry.after)];
      // Yalnız gerçekten değişen alanlar gösterilir.
      const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
      return {
        id: entry.id,
        at: entry.createdAt.toISOString(),
        actor: entry.actorLabel,
        action: entry.action,
        target: (entry.targetId && names.get(entry.targetId)) || "",
        changes: keys.map((key) => ({ key, before: before[key] ?? null, after: after[key] ?? null })),
        reason: entry.reason,
      };
    }),
  };
}
export type AuditRow = Awaited<ReturnType<typeof listAudit>>["rows"][number];
