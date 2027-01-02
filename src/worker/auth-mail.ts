import { z } from "zod";
import type { MailMessage } from "@/integrations/mail";
import { createFormat } from "@/i18n/format";
import { parseLocale, type Locale } from "@/i18n/config";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import tr from "@/messages/tr.json";
import { toLocal } from "@/domain/local-time";
import { unseal } from "@/server/crypto";
import type { Db } from "@/server/db";
import { renderEmail } from "@/server/email-template";
import { PermanentError, type ClaimedEvent } from "@/server/outbox";

const messages = { nl, en, tr } satisfies Record<Locale, unknown>;

interface MailContext {
  db: Db;
  appUrl: string;
  secret: string;
  checkRecipient: string;
}

/** Ham anahtar e-postada adresin # bölümündedir; sunucu günlüklerine ve yönlendiren başlığına yazılmaz. */
const link = (appUrl: string, path: string, token: string) => `${new URL(appUrl).origin}${path}#${token}`;

async function readToken({ db, secret }: MailContext, event: ClaimedEvent): Promise<string> {
  const { sealedPayload, sealedExpiresAt } = await db.outboxEvent.findUniqueOrThrow({ where: { id: event.id }, select: { sealedPayload: true, sealedExpiresAt: true } });
  if (!sealedPayload || !sealedExpiresAt || sealedExpiresAt <= new Date()) throw new PermanentError("LINK_EXPIRED");
  return unseal(secret, sealedPayload);
}

export async function loginMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const payload = z.object({ email: z.email(), locale: z.string(), member: z.boolean().default(false) }).parse(event.payload);
  const locale = parseLocale(payload.locale.toLowerCase());
  const url = link(context.appUrl, payload.member ? "/inloggen/bevestigen" : "/admin/login/verify", await readToken(context, event));
  return renderEmail({ ...messages[locale].mail.login, to: payload.email, locale, url, logoUrl: new URL("/brand/easygo-logo.png", context.appUrl).toString() });
}

const recipient = z.object({ email: z.email(), name: z.string(), locale: z.string() });
const logoOf = ({ appUrl }: MailContext) => new URL("/brand/easygo-logo.png", appUrl).toString();

/** Yeni hesap ve yeni adres aynı biçimde doğrulanır. */
export async function confirmAddressMail(context: MailContext, event: ClaimedEvent, kind: "register" | "newEmail"): Promise<MailMessage> {
  const payload = recipient.parse(event.payload);
  const locale = parseLocale(payload.locale.toLowerCase());
  const url = link(context.appUrl, kind === "register" ? "/account/bevestigen" : "/account/e-mail", await readToken(context, event));
  return renderEmail({ ...messages[locale].mail[kind], to: payload.email, locale, url, logoUrl: logoOf(context) });
}

/** Eski adrese giden uyarı. */
export function emailChangedMail(context: MailContext, event: ClaimedEvent): MailMessage {
  const payload = recipient.parse(event.payload);
  const locale = parseLocale(payload.locale.toLowerCase());
  return renderEmail({ ...messages[locale].mail.emailChanged, to: payload.email, locale, url: new URL("/contact", context.appUrl).toString(), logoUrl: logoOf(context) });
}

/** İşletmeye giden iş; müşterinin adı ve adresi yalnız panelde görünür. */
export async function privacyMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { privacyRequestId } = z.object({ privacyRequestId: z.uuid() }).parse(event.payload);
  const request = await context.db.privacyRequest.findUniqueOrThrow({ where: { id: privacyRequestId } });
  const { mail, privacyAdmin } = messages.nl;
  const fill = (text: string) => text.replace("{date}", createFormat("nl").dateNumeric(toLocal(request.dueAt.toISOString()).date)).replace("{kind}", privacyAdmin.kinds[request.kind as "EXPORT"].toLowerCase());
  return renderEmail({ ...mail.privacy, subject: fill(mail.privacy.subject), text: fill(mail.privacy.text), note: mail.office, to: context.checkRecipient, locale: "nl", url: new URL("/admin/customers/privacy", context.appUrl).toString(), logoUrl: logoOf(context) });
}

/** Geri alınmış veya kabul edilmiş davet için ileti gönderilmez. */
export async function invitationMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { invitationId } = z.object({ invitationId: z.uuid() }).parse(event.payload);
  const invitation = await context.db.staffInvitation.findUnique({ where: { id: invitationId } });
  if (!invitation || invitation.revokedAt || invitation.acceptedAt) throw new PermanentError("INVITATION_CLOSED");
  const locale = parseLocale(invitation.locale.toLowerCase());
  const copy = messages[locale].mail.invitation;
  const fill = (text: string) =>
    text
      .replace("{role}", messages[locale].users.roles[invitation.role as "OWNER" | "ADMIN"])
      .replace("{until}", createFormat(locale).dateTime(invitation.expiresAt.toISOString()));
  const url = link(context.appUrl, "/admin/invitation", await readToken(context, event));
  return renderEmail({ ...copy, text: fill(copy.text), note: fill(copy.note), to: invitation.email, locale, url, logoUrl: new URL("/brand/easygo-logo.png", context.appUrl).toString() });
}
