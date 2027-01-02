import { z } from "zod";
import { parseLocale } from "@/i18n/config";
import { createFormat } from "@/i18n/format";
import type { MailMessage } from "@/integrations/mail";
import { paymentLabel } from "@/domain/contact";
import { cancellationsOf } from "@/server/cancellations";
import { renderEmail, type EmailCard } from "@/server/email-template";
import type { ClaimedEvent } from "@/server/outbox";
import { currentLink, withMoney } from "@/server/payments";
import { rideView } from "@/server/trips";
import { address, logo, rideCard, textsFor, viewUrl, type MailContext } from "@/worker/booking-mail";
import { documentPdf } from "@/worker/document-pdf";

const payload = z.object({ bookingId: z.uuid(), rideIds: z.array(z.uuid()).default([]), documentId: z.uuid().optional() });

async function read(context: MailContext, event: ClaimedEvent, office = false) {
  const { bookingId, rideIds, documentId } = payload.parse(event.payload);
  const booking = await context.db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: withMoney });
  const locale = office ? "nl" : parseLocale(booking.locale.toLowerCase());
  const t = textsFor(locale);
  const all = await cancellationsOf(context.db, bookingId);
  return {
    booking,
    documentId,
    locale,
    t,
    format: createFormat(locale),
    rides: booking.rides.filter((ride) => rideIds.includes(ride.id)),
    remaining: booking.rides.filter((ride) => ride.status === "CONFIRMED" || ride.status === "IN_PROGRESS"),
    cancelled: rideIds.map((id) => all.get(id)).filter((item) => item !== undefined),
    shared: {
      to: office ? context.checkRecipient : booking.contactEmail,
      locale,
      reference: booking.ref,
      greeting: office ? undefined : t("mail.greeting", { name: booking.contactName }),
      closing: office ? undefined : t("mail.closing"),
      note: t(office ? "mail.office" : "mail.received.note"),
      logoUrl: logo(context),
    },
    view: async (route = "") => viewUrl(context, await currentLink(context.db, context.secret, bookingId, "BOOKING_VIEW")).replace("/aanvraag#", `/aanvraag${route}#`),
  };
}

/** İade metni kaydın o anki durumundan seçilir; ödeme alınmadıysa iade sözü verilmez. */
export async function cancelledMail(context: MailContext, event: ClaimedEvent, office: boolean): Promise<MailMessage> {
  const { booking, t, format, cancelled, remaining, shared, view } = await read(context, event, office);
  const review = cancelled.some((item) => item.decision === "REVIEW");
  const cards = cancelled.map((item): EmailCard => ({
    title: format.time(item.pickupAt),
    subtitle: format.dateTime(item.pickupAt),
    places: [
      { label: t("ride.pickup"), value: item.from },
      { label: t("address.destination"), value: item.to },
    ],
    rows: [
      { label: t("cancel.receivedAt"), value: format.dateTime(item.receivedAt) },
      ...(item.paidCents ? [{ label: t("cancel.paid"), value: format.money(item.paidCents) }] : []),
      ...(item.decision === "REVIEW" ? [{ label: t("cancel.maximum"), value: format.money(item.limitCents) }] : []),
      ...(item.dueCents ? [{ label: t("cancel.back"), value: format.money(item.dueCents), strong: true }] : []),
    ],
  }));
  const back = cancelled.reduce((sum, item) => sum + (item.dueCents ?? 0), 0);
  const key = review ? "review" : back > 0 ? "refund" : "free";
  return renderEmail({
    ...shared,
    subject: t(office ? "mail.cancelled.officeSubject" : review ? "mail.cancelled.subjectReview" : "mail.cancelled.subject", { ref: booking.ref }),
    heading: t(office ? "mail.cancelled.officeHeading" : "mail.cancelled.heading"),
    text: [office ? t(review ? "mail.cancelled.officeReview" : "mail.cancelled.officeFree") : t(cancelled[0]?.initiator === "COMPANY" ? "mail.cancelled.byUs" : "mail.cancelled.text"), !office && t(`mail.cancelled.${key}`, { amount: format.money(back), limit: format.money(cancelled.reduce((sum, item) => sum + item.limitCents, 0)) })].filter(Boolean).join(" "),
    callout: remaining.length && !office ? { title: t("mail.cancelled.remaining"), text: remaining.map((ride) => format.dateTime(ride.pickupAt.toISOString())).join(", ") } : undefined,
    cards,
    button: t(office ? "mail.requested.button" : "mail.cancelled.button"),
    url: office ? address(context, review ? "/admin/payments/cancellations" : `/admin/requests/${booking.id}`) : await view(),
  });
}

/** AC-17: karar, hesap ve gerekçe birlikte gider. */
export async function decidedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, t, format, cancelled, shared, view } = await read(context, event);
  const item = cancelled[0]!;
  const fee = item.feeCents ?? 0;
  return renderEmail({
    ...shared,
    subject: t("mail.decided.subject", { ref: booking.ref }),
    heading: t("mail.decided.heading"),
    text: [fee > 0 ? t("mail.decided.fee", { fee: format.money(fee) }) : t("mail.decided.free"), item.dueCents ? t("mail.decided.refund", { amount: format.money(item.dueCents) }) : item.paidCents === 0 && fee > 0 ? t("mail.decided.unpaid") : ""].filter(Boolean).join(" "),
    callout: item.reason ? { title: t("cancel.explanation"), text: item.reason } : undefined,
    cards: [
      {
        title: t("cancel.calculation"),
        rows: [
          { label: t("cancel.paid"), value: format.money(item.paidCents) },
          { label: t("cancel.seen"), value: format.money(item.limitCents) },
          { label: t("cancel.loss"), value: format.money(item.netLossCents ?? 0) },
          { label: t("cancel.fee"), value: format.money(fee) },
          { label: t("cancel.back"), value: format.money(item.dueCents ?? 0), strong: true },
        ],
      },
    ],
    button: t("mail.decided.button"),
    url: await view(),
    ...(fee > 0 && { link: { text: t("cancel.dispute.action"), url: await view("/bezwaar") } }),
  });
}

/** Yalnız para gerçekten geri verildikten sonra gider; düzeltme belgesi ektedir. */
export async function refundedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, documentId, t, format, shared, view } = await read(context, event);
  const { totalCents } = await context.db.document.findUniqueOrThrow({ where: { id: documentId! }, select: { totalCents: true } });
  const { number, content } = await documentPdf(context.db, documentId!);
  return renderEmail({
    ...shared,
    subject: t("mail.refunded.subject", { ref: booking.ref }),
    heading: t("mail.refunded.heading", { amount: format.money(totalCents) }),
    text: t("mail.refunded.text", { amount: format.money(totalCents) }),
    button: t("mail.cancelled.button"),
    url: await view(),
    attachments: [{ filename: `${number}.pdf`, content, contentType: "application/pdf" }],
  });
}

export async function disputeMail(context: MailContext, event: ClaimedEvent, office: boolean): Promise<MailMessage> {
  const { booking, t, cancelled, shared, view } = await read(context, event, office);
  return renderEmail({
    ...shared,
    subject: t(office ? "mail.dispute.officeSubject" : "mail.dispute.subject", { ref: booking.ref }),
    heading: t(office ? "mail.dispute.officeHeading" : "mail.dispute.heading"),
    text: t(office ? "mail.dispute.officeText" : "mail.dispute.text"),
    button: t(office ? "mail.requested.button" : "mail.cancelled.button"),
    url: office ? address(context, `/admin/payments/cancellations/${cancelled[0]!.id}`) : await view(),
  });
}

export async function disputeResolvedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, t, format, cancelled, shared, view } = await read(context, event);
  const item = cancelled[0]!;
  return renderEmail({
    ...shared,
    subject: t("mail.disputeDone.subject", { ref: booking.ref }),
    heading: t("mail.disputeDone.heading"),
    text: item.dispute?.status === "UPHELD" ? t("mail.disputeDone.upheld", { fee: format.money(item.feeCents ?? 0) }) : t("mail.disputeDone.rejected"),
    callout: item.dispute?.resolution ? { title: t("cancel.explanation"), text: item.dispute.resolution } : undefined,
    button: t("mail.cancelled.button"),
    url: await view(),
  });
}

/** Anlaşılan yeni saat; ücret değişmez, ücretsiz iptal süresi yeni saate göredir. */
export async function movedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, t, locale, format, rides, shared, view } = await read(context, event);
  const payment = t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`);
  return renderEmail({
    ...shared,
    subject: t("mail.moved.subject", { ref: booking.ref }),
    heading: t("mail.moved.heading"),
    text: t("mail.moved.text", { when: format.dateTime(rides[0]!.pickupAt.toISOString()) }),
    cards: rides.map((ride) => rideCard(t, locale, rideView(ride.acceptedQuoteRide), payment, true)),
    button: t("mail.confirmed.button"),
    url: await view(),
  });
}
