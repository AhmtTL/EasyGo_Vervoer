import { createTranslator } from "next-intl";
import { includedVat } from "@/domain/pricing";
import { toLocal } from "@/domain/local-time";
import { parseLocale, type Locale } from "@/i18n/config";
import { createFormat } from "@/i18n/format";
import { renderPdf, type PdfContent } from "@/integrations/pdf";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import tr from "@/messages/tr.json";
import type { Db } from "@/server/db";
import { currentStore, storedPdf } from "@/server/documents";

const messages = { nl, en, tr } satisfies Record<Locale, unknown>;

/** Belge içeriği yalnız saklanan kayıttan gelir; tutar yeniden hesaplanmaz. */
async function contentOf(db: Db, id: string): Promise<PdfContent> {
  const document = await db.document.findUniqueOrThrow({
    where: { id },
    include: {
      settlement: { include: { allocations: true } },
      refund: true,
      previousDocument: { select: { number: true } },
      booking: { include: { customer: { select: { companyName: true } }, rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: { include: { stops: { orderBy: { seq: "asc" } } } }, assignments: { where: { endedAt: null }, include: { vehicle: true, driver: true } } } } } },
    },
  });
  const locale = parseLocale(document.locale.toLowerCase());
  const t = createTranslator({ locale, messages: messages[locale] as typeof nl });
  const format = createFormat(locale);
  const { booking, settlement } = document;
  const placeOf = ({ label, address }: { label: string; address: string }) => (address.startsWith(label) ? address : `${label}, ${address}`);
  const vatCents = includedVat(document.totalCents, document.vatBps);
  const shared = {
    locale,
    reference: document.number,
    issuedAt: document.issuedAt,
    // Doğrulanmış şirket bilgisi gelene kadar yerinde açık işaret durur.
    company: ["EasyGo Vervoer", ...(["address", "coc", "vat"] as const).map((key) => `${t(`pdf.company.${key}`)}: ${t("pdf.company.soon")}`)],
    totals: [
      { label: t("pdf.net"), amount: format.money(document.totalCents - vatCents) },
      { label: t("pdf.vat", { rate: format.number(document.vatBps / 100, document.vatBps % 100 ? 1 : 0) }), amount: format.money(vatCents) },
    ],
    footer: t("pdf.footer"),
  };
  if (document.type === "INVOICE" && settlement) {
    return {
      ...shared,
      title: t("pdf.invoice.title", { number: document.number }),
      recipient: { title: t("pdf.invoice.to"), lines: [booking.customer.companyName, booking.contactName, booking.contactEmail].filter((line) => line !== null) },
      facts: [
        [t("pdf.number"), document.number],
        [t("pdf.date"), format.dateFull(toLocal(document.issuedAt.toISOString()).date)],
        [t("ride.reference"), booking.ref],
        [t("pdf.invoice.paidOn"), format.dateTime(settlement.receivedAt.toISOString())],
        [t("forms.payment"), t(`finance.methods.${settlement.method}`)],
      ],
      lines: settlement.allocations.map(({ rideId, amountCents }) => {
        const { pickupAt, acceptedQuoteRide } = booking.rides.find((ride) => ride.id === rideId)!;
        return { text: t("pdf.invoice.line", { when: format.dateTime(pickupAt.toISOString()) }), detail: acceptedQuoteRide.stops.map(placeOf).join(" → "), amount: format.money(amountCents) };
      }),
      totals: [...shared.totals, { label: t("pdf.invoice.paid"), amount: format.money(document.totalCents), strong: true }],
      note: t("pdf.invoice.note"),
    };
  }
  if (document.refund) {
    const { rideId, settledAt } = document.refund;
    const { pickupAt, acceptedQuoteRide } = booking.rides.find((ride) => ride.id === rideId)!;
    return {
      ...shared,
      title: t("pdf.credit.title", { number: document.number }),
      recipient: { title: t("pdf.invoice.to"), lines: [booking.customer.companyName, booking.contactName, booking.contactEmail].filter((line) => line !== null) },
      facts: [
        [t("pdf.number"), document.number],
        [t("pdf.date"), format.dateFull(toLocal(document.issuedAt.toISOString()).date)],
        [t("pdf.credit.original"), document.previousDocument!.number],
        [t("ride.reference"), booking.ref],
        [t("pdf.credit.paidBack"), settledAt ? format.dateTime(settledAt.toISOString()) : "–"],
      ],
      lines: [{ text: t("pdf.invoice.line", { when: format.dateTime(pickupAt.toISOString()) }), detail: acceptedQuoteRide.stops.map(placeOf).join(" → "), amount: format.money(-document.totalCents) }],
      totals: [
        { label: t("pdf.net"), amount: format.money(vatCents - document.totalCents) },
        { label: shared.totals[1]!.label, amount: format.money(-vatCents) },
        { label: t("pdf.credit.total"), amount: format.money(-document.totalCents), strong: true },
      ],
      note: t("pdf.credit.note"),
    };
  }
  const ride = booking.rides.find((item) => item.id === document.rideId)!;
  const { stops, metres, passengers } = ride.acceptedQuoteRide;
  const [assigned] = ride.assignments;
  const time = (at: Date | null) => (at ? format.dateTime(at.toISOString()) : "–");
  return {
    ...shared,
    title: t("pdf.receipt.title", { ref: booking.ref }),
    facts: [
      [t("pdf.number"), document.number],
      [t("pdf.receipt.started"), time(ride.startedAt)],
      [t("pdf.receipt.ended"), time(ride.completedAt)],
      [t("ride.pickup"), placeOf(stops[0]!)],
      ...stops.slice(1, -1).map((stop): [string, string] => [t("address.stop"), placeOf(stop)]),
      [t("address.destination"), placeOf(stops.at(-1)!)],
      [t("pdf.receipt.distance"), t("common.km", { value: format.number(metres / 1000, 1) })],
      [t("forms.passengers"), String(passengers)],
      [t("pdf.receipt.driver"), assigned?.driver.name ?? "–"],
      [t("pdf.receipt.vehicle"), [assigned?.vehicle.name, assigned?.vehicle.licensePlate].filter(Boolean).join(" · ") || "–"],
    ],
    lines: [],
    totals: [...shared.totals, { label: t("ride.fare"), amount: format.money(document.totalCents), strong: true }],
    note: t("pdf.receipt.note"),
  };
}

/** Kayıtlı PDF varsa onu, yoksa yeni üretileni döndürür. */
export const documentPdf = (db: Db, id: string) => storedPdf(db, currentStore(), id, async () => renderPdf(await contentOf(db, id)));
