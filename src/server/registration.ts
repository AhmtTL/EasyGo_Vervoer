import { z } from "zod";
import type { Locale, Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import { audit } from "@/server/audit";
import { newToken, seal, sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";
import { enqueue } from "@/server/outbox";

type Tx = Prisma.TransactionClient;
const LINK_MINUTES = 60;
const registration = z.object({ name: z.string(), email: z.string(), locale: z.enum(["NL", "EN", "TR"]) });
const emailChange = z.object({ userId: z.string(), email: z.string() });

/** Ham anahtar yalnız şifreli kuyruk kaydındadır; doğrulama satırında özeti durur. */
async function issue(tx: Tx, secret: string, kind: "register" | "email", value: object, type: string, payload: Prisma.InputJsonObject) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + LINK_MINUTES * 60_000);
  const { id } = await tx.verification.create({ data: { identifier: `${kind}:${sha256(token)}`, value: JSON.stringify(value), expiresAt } });
  await tx.outboxEvent.create({ data: { eventKey: `${type}:${id}`, type, payload, sealedPayload: seal(secret, token), sealedExpiresAt: expiresAt } });
}

/** Bağlantı bir kez kullanılır; eşzamanlı iki istekten yalnız biri satırı siler. */
async function consume<T>(tx: Tx, kind: "register" | "email", token: string, schema: z.ZodType<T>): Promise<T> {
  const identifier = `${kind}:${sha256(token)}`;
  const row = await tx.verification.findFirst({ where: { identifier, expiresAt: { gt: new Date() } } });
  if (!row || (await tx.verification.deleteMany({ where: { id: row.id } })).count !== 1) throw new ApiError(410, "LINK_INVALID");
  return schema.parse(JSON.parse(row.value));
}

/** Hesap, adres doğrulanana kadar açılmaz. */
export const queueRegistration = (db: Db, secret: string, input: { name: string; email: string; locale: Locale }) =>
  db.$transaction((tx) => issue(tx, secret, "register", input, "auth.register_link", { email: input.email, name: input.name, locale: input.locale }));

/** Aynı adresle verilmiş misafir rezervasyonları burada bağlanmaz; müşteri panelde kendisi ister (EC-18). */
export async function completeRegistration(db: Db, token: string): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const { name, email, locale } = await consume(tx, "register", token, registration);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`register:${email}`}))`;
    if (await tx.user.findUnique({ where: { email }, select: { id: true } })) throw new ApiError(409, "EMAIL_IN_USE");
    const user = await tx.user.create({ data: { name, email, locale, emailVerified: true, role: "CUSTOMER", customer: { create: { name, email, locale, phone: "" } } }, select: { id: true } });
    await audit(tx, { id: user.id, label: name }, { action: "account.created", targetType: "user", targetId: user.id });
    return user;
  });
}

/** Yeni adres, oraya giden bağlantı açılınca geçerli olur. Kullanılan bir adres yanıttan anlaşılmaz. */
export async function requestEmailChange(tx: Tx, secret: string, member: { id: string; name: string; locale: Locale }, email: string): Promise<void> {
  if (await tx.user.findUnique({ where: { email }, select: { id: true } })) return;
  await issue(tx, secret, "email", { userId: member.id, email }, "auth.email_link", { email, name: member.name, locale: member.locale });
}

export async function confirmEmailChange(db: Db, token: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const { userId, email } = await consume(tx, "email", token, emailChange);
    const user = await tx.user.findFirst({ where: { id: userId, status: "ACTIVE", role: "CUSTOMER" } });
    if (!user) throw new ApiError(410, "LINK_INVALID");
    if (await tx.user.findUnique({ where: { email }, select: { id: true } })) throw new ApiError(409, "EMAIL_IN_USE");
    await tx.user.update({ where: { id: userId }, data: { email, revision: { increment: 1 } } });
    await tx.customer.updateMany({ where: { userId }, data: { email, revision: { increment: 1 } } });
    // Eski adrese haber verilir; değişikliği başkası yaptıysa müşteri fark eder.
    await enqueue(tx, { eventKey: `auth.email_changed:${sha256(token)}`, type: "auth.email_changed", payload: { email: user.email, name: user.name, locale: user.locale } });
    await audit(tx, { id: userId, label: user.name }, { action: "account.email_changed", targetType: "user", targetId: userId });
  });
}
