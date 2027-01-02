import { createTranslator } from "next-intl";
import { z } from "zod";
import type { MailMessage } from "@/integrations/mail";
import { paymentLabel } from "@/domain/contact";
import { toLocal } from "@/domain/local-time";
import { parseLocale, type Locale } from "@/i18n/config";
import { createFormat } from "@/i18n/format";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import tr from "@/messages/tr.json";
import { tokenFor } from "@/server/action-token";
import { bookingDetail } from "@/server/bookings";
import type { Db } from "@/server/db";
import { renderEmail, type EmailCard } from "@/server/email-template";
import type { ClaimedEvent } from "@/server/outbox";
import { rideView, type RideView } from "@/server/trips";

const messages = { nl, en, tr } satisfies Record<Locale, unknown>;
interface MailContext {
  db: Db;
  appUrl: string;
  secret: string;
  checkRecipient: string;
}

const textsFor = (locale: Locale) => createTranslator({ locale, messages: messages[locale] as typeof nl });
type Texts = ReturnType<typeof textsFor>;
const address = (context: MailContext, path: string) => `${new URL(context.appUrl).origin}${path}`;
const logo = (context: MailContext) => address(context, "/brand/easygo-logo.png");

/** Her yolculuk kendi saati, noktaları, tutarı ve iptal koşuluyla yazılır. */
function rideCard(t: Texts, locale: Locale, ride: RideView, payment: string, terms: boolean): EmailCard {
  const format = createFormat(locale);
  const when = (instant: string) => `${format.dayHeading(toLocal(instant).date)} ${toLocal(instant).date.slice(0, 4)}`;
  const last = ride.points.length - 1;
  const free = toLocal(ride.freeUntil);
  return {
    title: format.time(ride.pickupAt),
    subtitle: when(ride.pickupAt),
    places: ride.points.map(({ label, address: detail }, index) => ({ label: t(index === 0 ? "ride.pickup" : index === last ? "address.destination" : "address.stop"), value: detail.startsWith(label) ? detail : `${label}, ${detail}` })),
    rows: [
      ...(ride.targetArrivalAt ? [{ label: t("booking.atAirport"), value: format.dateTime(ride.targetArrivalAt) }] : []),
      { label: t("forms.passengers"), value: String(ride.passengers) },
      { label: t("forms.payment"), value: payment },
      { label: t("booking.price"), value: format.money(ride.grossCents), strong: true },
    ],
    note: terms
      ? {
          title: t("mail.received.cancel"),
          text: ride.limitCents > 0 ? t("mail.received.cancelText", { date: format.dateLong(free.date), time: free.time, rate: `${ride.rateBps / 100}%`, limit: format.money(ride.limitCents) }) : t("price.cancellationFree"),
        }
      : undefined,
  };
}

async function read(context: MailContext, event: ClaimedEvent) {
  const { bookingId, tokenId } = z.object({ bookingId: z.uuid(), tokenId: z.uuid().optional() }).parse(event.payload);
  const booking = await context.db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingDetail });
  return { booking, tokenId, rides: booking.rides.map((ride) => rideView(ride.acceptedQuoteRide)) };
}

function totalCard(t: Texts, locale: Locale, rides: RideView[]): EmailCard[] {
  return rides.length > 1 ? [{ title: createFormat(locale).money(rides.reduce((sum, ride) => sum + ride.grossCents, 0)), subtitle: t("price.total") }] : [];
}

/** Anahtar adresin # bölümündedir; sunucu günlüklerine yazılmaz ve açılışta karar verilmez. */
const viewUrl = (context: MailContext, tokenId: string) => address(context, `/aanvraag#${tokenFor(context.secret, tokenId)}`);

export async function receivedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, tokenId, rides } = await read(context, event);
  const locale = parseLocale(booking.locale.toLowerCase());
  const t = textsFor(locale);
  return renderEmail({
    to: booking.contactEmail,
    locale,
    reference: booking.ref,
    subject: t("mail.received.subject", { ref: booking.ref }),
    heading: t("mail.received.heading"),
    greeting: t("mail.greeting", { name: booking.contactName }),
    text: t("mail.received.text"),
    callout: { title: t("mail.received.pending"), text: t("mail.received.pendingText") },
    cards: [...rides.map((ride) => rideCard(t, locale, ride, t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`), true)), ...totalCard(t, locale, rides)],
    button: t("mail.received.button"),
    url: viewUrl(context, tokenId!),
    closing: t("mail.closing"),
    note: t("mail.received.note"),
    logoUrl: logo(context),
  });
}

/** İşletmeye: konu satırında adres veya müşteri adı yoktur. */
export async function requestedMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, rides } = await read(context, event);
  const t = textsFor("nl");
  return renderEmail({
    to: context.checkRecipient,
    locale: "nl",
    reference: booking.ref,
    subject: t("mail.requested.subject", { ref: booking.ref, when: createFormat("nl").dateTimeNumeric(rides[0]!.pickupAt) }),
    heading: t("mail.requested.heading"),
    text: t("mail.requested.text"),
    cards: [...rides.map((ride) => rideCard(t, "nl", ride, t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`), false)), ...totalCard(t, "nl", rides)],
    button: t("mail.requested.button"),
    // Talep ekranı S06 ile gelir; o zamana kadar müşterinin sayfası açılır.
    url: address(context, `/admin/customers/${booking.customerId}`),
    note: t("mail.office"),
    logoUrl: logo(context),
  });
}

export async function withdrawnMail(context: MailContext, event: ClaimedEvent, office: boolean): Promise<MailMessage> {
  const { booking } = await read(context, event);
  const locale = office ? "nl" : parseLocale(booking.locale.toLowerCase());
  const t = textsFor(locale);
  return renderEmail({
    to: office ? context.checkRecipient : booking.contactEmail,
    locale,
    reference: booking.ref,
    subject: t("mail.withdrawn.subject", { ref: booking.ref }),
    heading: t(office ? "mail.withdrawn.officeHeading" : "mail.withdrawn.heading"),
    greeting: office ? undefined : t("mail.greeting", { name: booking.contactName }),
    text: t(office ? "mail.withdrawn.officeText" : "mail.withdrawn.text"),
    button: t(office ? "mail.withdrawn.officeButton" : "mail.withdrawn.button"),
    url: address(context, office ? `/admin/customers/${booking.customerId}` : "/reserveren"),
    closing: office ? undefined : t("mail.closing"),
    note: t(office ? "mail.office" : "mail.received.note"),
    logoUrl: logo(context),
  });
}

export async function linkMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { booking, tokenId } = await read(context, event);
  const locale = parseLocale(booking.locale.toLowerCase());
  const t = textsFor(locale);
  return renderEmail({
    to: booking.contactEmail,
    locale,
    reference: booking.ref,
    subject: t("mail.link.subject", { ref: booking.ref }),
    heading: t("mail.link.heading"),
    greeting: t("mail.greeting", { name: booking.contactName }),
    text: t("mail.link.text"),
    button: t("mail.received.button"),
    url: viewUrl(context, tokenId!),
    note: t("mail.link.note"),
    logoUrl: logo(context),
  });
}

/** Otomatik fiyat verilemeyen rota; yanıtla düğmesi müşteriye yazar. */
export async function quoteRequestMail(context: MailContext, event: ClaimedEvent): Promise<MailMessage> {
  const { quoteRequestId } = z.object({ quoteRequestId: z.uuid() }).parse(event.payload);
  const request = await context.db.quoteRequest.findUniqueOrThrow({ where: { id: quoteRequestId }, include: { rides: { orderBy: { seq: "asc" }, include: { stops: { orderBy: { seq: "asc" } } } } } });
  const t = textsFor("nl");
  const format = createFormat("nl");
  const mail = renderEmail({
    to: context.checkRecipient,
    locale: "nl",
    reference: request.ref,
    subject: t("mail.quote.subject", { ref: request.ref }),
    heading: t("mail.quote.heading"),
    text: t(`mail.quote.reasons.${request.reasonCode as "ROUTE"}`),
    cards: [
      ...request.rides.map((ride): EmailCard => {
        const at = ride.pickupAt ?? ride.targetArrivalAt;
        return {
          title: at ? format.time(at.toISOString()) : t("quote.noMoment"),
          subtitle: at ? `${format.dateFull(toLocal(at.toISOString()).date)}${ride.targetArrivalAt ? ` · ${t("booking.atAirport")}` : ""}` : undefined,
          places: ride.stops.map((stop, index) => ({ label: t(index === 0 ? "ride.pickup" : index === ride.stops.length - 1 ? "address.destination" : "address.stop"), value: stop.address })),
          rows: [{ label: t("forms.passengers"), value: String(ride.passengers) }],
        };
      }),
      {
        title: request.name,
        rows: [
          { label: t("forms.email"), value: request.email },
          { label: t("forms.phone"), value: request.phone },
          { label: t("preferences.language"), value: request.locale },
          ...(request.message ? [{ label: t("forms.note"), value: request.message }] : []),
        ],
      },
    ],
    button: t("mail.quote.button"),
    url: `mailto:${request.email}`,
    note: t("mail.office"),
    logoUrl: logo(context),
  });
  return { ...mail, replyTo: request.email };
}
