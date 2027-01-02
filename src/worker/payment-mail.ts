import { z } from "zod";
import { parseLocale } from "@/i18n/config";
import { createFormat } from "@/i18n/format";
import type { MailMessage } from "@/integrations/mail";
import { renderEmail } from "@/server/email-template";
import { PermanentError, type ClaimedEvent } from "@/server/outbox";
import { currentLink, moneyOf, withMoney } from "@/server/payments";
import { address, logo, payButton, textsFor, viewUrl, type MailContext } from "@/worker/booking-mail";
import { documentPdf } from "@/worker/document-pdf";

const payload = z.object({ bookingId: z.uuid(), documentId: z.uuid().optional(), paymentTokenId: z.uuid().optional() });

async function read(context: MailContext, event: ClaimedEvent) {
  const { bookingId, documentId, paymentTokenId } = payload.parse(event.payload);
  const booking = await context.db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: withMoney });
  const locale = parseLocale(booking.locale.toLowerCase());
  const t = textsFor(locale);
  return {
    booking,
    documentId,
    paymentTokenId,
    t,
    format: createFormat(locale),
    shared: { to: booking.contactEmail, locale, reference: booking.ref, greeting: t("mail.greeting", { name: booking.contactName }), closing: t("mail.closing"), note: t("mail.received.note"), logoUrl: logo(context) },
  };
}

/** Belge dosyası hazırlanamazsa ileti gitmez; iş kuyrukta yeniden denenir. */
async function withDocument(context: MailContext, documentId: string) {
  const { number, content } = await documentPdf(context.db, documentId);
  return { number, attachments: [{ filename: `${number}.pdf`, content, contentType: "application/pdf" }] };
}

export async function paymentReceivedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, documentId, t, format, shared } = await read(context, event);
  const { totalCents } = await context.db.document.findUniqueOrThrow({ where: { id: documentId! } });
  const { number, attachments } = await withDocument(context, documentId!);
  return renderEmail({
    ...shared,
    subject: t("mail.paid.subject", { number }),
    heading: t("mail.paid.heading"),
    text: t("mail.paid.text", { amount: format.money(totalCents), ref: booking.ref }),
    button: t("mail.confirmed.button"),
    url: viewUrl(context, await currentLink(context.db, context.secret, booking.id, "BOOKING_VIEW")),
    attachments,
  });
}

export async function rideCompletedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, documentId, t, shared } = await read(context, event);
  const { attachments } = await withDocument(context, documentId!);
  return renderEmail({
    ...shared,
    subject: t("mail.completed.subject", { ref: booking.ref }),
    heading: t("mail.completed.heading"),
    text: t("mail.completed.text"),
    button: t("common.contact"),
    url: address(context, "/contact"),
    attachments,
  });
}

/** Müşterinin veya yöneticinin istediği yeni bağlantı. */
export async function paymentLinkMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, paymentTokenId, t, format, shared } = await read(context, event);
  const { openCents } = moneyOf(booking);
  if (openCents === 0) throw new PermanentError("NOTHING_DUE");
  return renderEmail({ ...shared, subject: t("mail.payLink.subject", { ref: booking.ref }), heading: t("mail.payLink.heading"), text: t("mail.payLink.text", { amount: format.money(openCents), ref: booking.ref }), ...payButton(context, t, paymentTokenId!) });
}

/** EC-20: hatırlatmanın koşulu gönderim anında yeniden okunur; borç kapandıysa veya ödeme sürüyorsa ileti gitmez. */
export async function paymentOpenMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage | { to: string; skip: string }> {
  const { booking, t, format, shared } = await read(context, event);
  const { state, openCents } = moneyOf(booking);
  if (booking.paymentChoice !== "ONLINE" || (state !== "failed" && state !== "onlineDue")) return { to: booking.contactEmail, skip: openCents === 0 ? "NOTHING_DUE" : "NOT_OPEN" };
  return renderEmail({
    ...shared,
    subject: t("mail.payOpen.subject", { ref: booking.ref }),
    heading: t("mail.payOpen.heading"),
    text: t("mail.payOpen.text", { amount: format.money(openCents) }),
    ...payButton(context, t, await currentLink(context.db, context.secret, booking.id, "PAYMENT")),
  });
}
