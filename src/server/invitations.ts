import type { Locale, Prisma, UserRole } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import { audit, type Actor } from "@/server/audit";
import { newToken, seal, sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;
export type InvitableRole = Extract<UserRole, "OWNER" | "ADMIN">;
const VALID_HOURS = 72;

interface Invite {
  email: string;
  role: InvitableRole;
  locale: Locale;
}

/** Daveti ve tek teslimat olayını aynı işlemde oluşturur. Ham anahtar yalnız şifreli kuyruk kaydında bulunur. */
export async function createInvitation(tx: Tx, secret: string, actor: Actor, input: Invite): Promise<string> {
  const email = input.email.toLowerCase();
  // Aynı e-postaya eşzamanlı iki davet sıraya girer.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`invite:${email}`}))`;
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) throw new ApiError(409, "EMAIL_IN_USE", { field: "email" });
  const open = await tx.staffInvitation.findFirst({ where: { email, acceptedAt: null, revokedAt: null } });
  if (open && open.expiresAt > new Date()) throw new ApiError(409, "INVITATION_OPEN", { field: "email" });
  if (open) await tx.staffInvitation.update({ where: { id: open.id }, data: { revokedAt: new Date() } });

  const token = newToken();
  const expiresAt = new Date(Date.now() + VALID_HOURS * 3_600_000);
  const invitation = await tx.staffInvitation.create({
    data: { email, role: input.role, locale: input.locale, tokenDigest: sha256(token), invitedById: actor.id, expiresAt },
  });
  await tx.outboxEvent.create({
    data: {
      eventKey: `invitation:${invitation.id}`,
      type: "staff.invitation",
      payload: { invitationId: invitation.id },
      sealedPayload: seal(secret, token),
      sealedExpiresAt: expiresAt,
    },
  });
  await audit(tx, actor, { action: "invitation.created", targetType: "invitation", targetId: invitation.id, after: { role: input.role } });
  return invitation.id;
}

async function lockOpen(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM staff_invitations WHERE id = ${id}::uuid FOR UPDATE`;
  const invitation = await tx.staffInvitation.findUnique({ where: { id } });
  if (!invitation) throw new ApiError(404, "NOT_FOUND");
  if (invitation.acceptedAt) throw new ApiError(409, "INVITATION_USED");
  if (invitation.revokedAt) throw new ApiError(409, "INVITATION_REVOKED");
  return invitation;
}

export async function revokeInvitation(tx: Tx, actor: Actor, id: string): Promise<string> {
  await lockOpen(tx, id);
  await tx.staffInvitation.update({ where: { id }, data: { revokedAt: new Date() } });
  await audit(tx, actor, { action: "invitation.revoked", targetType: "invitation", targetId: id });
  return id;
}

/** Eski bağlantı geçersiz olur, yeni davet yeni anahtarla gönderilir. */
export async function renewInvitation(tx: Tx, secret: string, actor: Actor, id: string): Promise<string> {
  const { email, role, locale } = await lockOpen(tx, id);
  await tx.staffInvitation.update({ where: { id }, data: { revokedAt: new Date() } });
  return createInvitation(tx, secret, actor, { email, role: role as InvitableRole, locale });
}

const usable = (invitation: { expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null } | null) =>
  Boolean(invitation && !invitation.acceptedAt && !invitation.revokedAt && invitation.expiresAt > new Date());

/** Yalnız gösterir; daveti tüketmez. */
export async function previewInvitation(db: Db, token: string) {
  const invitation = await db.staffInvitation.findUnique({ where: { tokenDigest: sha256(token) } });
  if (!invitation || !usable(invitation)) throw new ApiError(410, "INVITATION_INVALID");
  return { email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt.toISOString() };
}

export async function acceptInvitation(db: Db, input: { token: string; name: string }): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const digest = sha256(input.token);
    await tx.$queryRaw`SELECT id FROM staff_invitations WHERE token_digest = ${digest} FOR UPDATE`;
    const invitation = await tx.staffInvitation.findUnique({ where: { tokenDigest: digest } });
    if (!invitation || !usable(invitation)) throw new ApiError(410, "INVITATION_INVALID");
    if (await tx.user.findUnique({ where: { email: invitation.email }, select: { id: true } })) throw new ApiError(409, "EMAIL_IN_USE");
    // Bağlantı yalnız bu adrese gönderildiği için e-posta doğrulanmış sayılır.
    const user = await tx.user.create({
      data: { name: input.name, email: invitation.email, emailVerified: true, role: invitation.role, locale: invitation.locale },
      select: { id: true, name: true },
    });
    await tx.staffInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date(), acceptedById: user.id } });
    await audit(tx, { id: user.id, label: user.name }, { action: "invitation.accepted", targetType: "user", targetId: user.id, after: { role: invitation.role } });
    return { id: user.id };
  });
}
