import type { Prisma, UserStatus } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import type { Db } from "@/server/db";
import type { InvitableRole } from "@/server/invitations";

const staffFields = { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true, twoFactorEnabled: true, revision: true } satisfies Prisma.UserSelect;
const view = ({ lastLoginAt, role, ...user }: Prisma.UserGetPayload<{ select: typeof staffFields }>) => ({
  ...user,
  role: role as InvitableRole,
  lastLoginAt: lastLoginAt?.toISOString() ?? null,
});
export type StaffUser = ReturnType<typeof view>;

export async function listStaff(db: Db, search = ""): Promise<StaffUser[]> {
  const contains = { contains: search, mode: "insensitive" as const };
  const users = await db.user.findMany({
    where: { role: { in: ["OWNER", "ADMIN"] }, ...(search && { OR: [{ name: contains }, { email: contains }] }) },
    select: staffFields,
    orderBy: { createdAt: "asc" },
  });
  return users.map(view);
}

export async function getStaffUser(db: Db, id: string): Promise<StaffUser> {
  const user = await db.user.findFirst({ where: { id, role: { in: ["OWNER", "ADMIN"] } }, select: staffFields });
  if (!user) throw new ApiError(404, "NOT_FOUND");
  return view(user);
}

export async function listOpenInvitations(db: Db) {
  const invitations = await db.staffInvitation.findMany({ where: { acceptedAt: null, revokedAt: null }, orderBy: { createdAt: "desc" } });
  return invitations.map(({ id, email, role, expiresAt }) => ({ id, email, role: role as InvitableRole, expiresAt: expiresAt.toISOString(), expired: expiresAt <= new Date() }));
}
export type OpenInvitation = Awaited<ReturnType<typeof listOpenInvitations>>[number];

/**
 * Rol ve erişim değişikliği. Etkin Owner satırları sırayla kilitlenir: eşzamanlı iki istek son Owner'ı kaldıramaz
 * ve bu sırada yetkisini kaybeden kişi işlemi tamamlayamaz.
 */
export async function setAccess(tx: Prisma.TransactionClient, actor: Actor, id: string, input: { role: InvitableRole; status: UserStatus; revision: number; reason?: string }): Promise<string> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid OR role = 'OWNER' ORDER BY id FOR UPDATE`;
  const owners = await tx.user.findMany({ where: { role: "OWNER", status: "ACTIVE" }, select: { id: true } });
  if (!owners.some((owner) => owner.id === actor.id)) throw new ApiError(403, "FORBIDDEN");
  const user = await tx.user.findFirst({ where: { id, role: { in: ["OWNER", "ADMIN"] } } });
  if (!user) throw new ApiError(404, "NOT_FOUND");
  if (user.revision !== input.revision) throw new ApiError(412, "STALE");
  if (user.role === input.role && user.status === input.status) return id;

  const staysOwner = input.role === "OWNER" && input.status === "ACTIVE";
  if (!staysOwner && !owners.some((owner) => owner.id !== id)) throw new ApiError(409, "LAST_OWNER");

  await tx.user.update({
    where: { id },
    data: { role: input.role, status: input.status, disabledAt: input.status === "DISABLED" ? (user.disabledAt ?? new Date()) : null, revision: { increment: 1 } },
  });
  // Yetkisi değişen kişi yeniden giriş yapar; Owner değilse açık davetleri de geçersiz olur.
  await tx.session.deleteMany({ where: { userId: id } });
  if (!staysOwner) await tx.staffInvitation.updateMany({ where: { invitedById: id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(tx, actor, {
    action: user.status !== input.status ? (input.status === "DISABLED" ? "user.disabled" : "user.enabled") : "user.role_changed",
    targetType: "user",
    targetId: id,
    before: { role: user.role, status: user.status },
    after: { role: input.role, status: input.status },
    reason: input.reason,
  });
  return id;
}

/** "phone" veya "computer" ve tarayıcı adı; ham tarayıcı bilgisi ekrana taşınmaz. */
export function describeDevice(userAgent: string | null): { phone: boolean; browser: string } {
  const agent = userAgent ?? "";
  const browser = (/Edg\//.test(agent) && "Edge") || (/Firefox\//.test(agent) && "Firefox") || (/Chrome\//.test(agent) && "Chrome") || (/Safari\//.test(agent) && "Safari") || "?";
  return { phone: /Mobi|Android|iPhone/.test(agent), browser };
}

export async function listSessions(db: Db, userId: string, currentToken: string) {
  const sessions = await db.session.findMany({ where: { userId, expiresAt: { gt: new Date() } }, orderBy: { updatedAt: "desc" } });
  return sessions
    .map(({ id, token, userAgent, updatedAt }) => ({ id, current: token === currentToken, activeAt: updatedAt.toISOString(), ...describeDevice(userAgent) }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}
export type DeviceSession = Awaited<ReturnType<typeof listSessions>>[number];

export const revokeOtherSessions = (db: Db, userId: string, currentToken: string) => db.session.deleteMany({ where: { userId, token: { not: currentToken } } });
