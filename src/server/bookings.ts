import type { InVehicleMethod, Locale, PaymentChoice, Prisma } from "@/generated/prisma/client";
import { TERMS_VERSION } from "@/domain/contact";
import { issueToken, tokenFor } from "@/server/action-token";
import { ApiError } from "@/server/api-error";
import { sha256 } from "@/server/crypto";
import { findConflicts, nearestStarts } from "@/server/availability";
import type { Db } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { currentOperation } from "@/server/operations";
import { jobOf } from "@/server/planning";
import { cancellationsOf, isFree } from "@/server/cancellations";
import { documentView } from "@/server/documents";
import { moneyOf, withMoney } from "@/server/payments";
import { closeProposal, notifyStaff } from "@/server/expire-proposals";
import { enqueue } from "@/server/outbox";
import { nextRef } from "@/server/sequence";
import { quoteRides, rideView } from "@/server/trips";

type Tx = Prisma.TransactionClient;
const DAY = 24 * 3_600_000;
/** Başvuru bağlantısı son yolculuktan sonra bu kadar gün açık kalır. */
const VIEW_DAYS = 30;

export interface BookingInput {
  quoteId: string;
  name: string;
  email: string;
  phone: string;
  locale: Locale;
  paymentChoice: PaymentChoice;
  inVehicleMethod: InVehicleMethod | null;
  termsVersion: string;
}

/** Süre ve tek kullanım veritabanı saatiyle, tek koşullu yazımda denetlenir. */
export async function consumeQuote(tx: Tx, quoteId: string): Promise<void> {
  const consumed = await tx.$executeRaw`UPDATE quotes SET consumed_at = now() WHERE id = ${quoteId}::uuid AND consumed_at IS NULL AND expires_at > now()`;
  if (consumed === 1) return;
  const quote = await tx.quote.findUnique({ where: { id: quoteId }, select: { consumedAt: true } });
  throw quote?.consumedAt ? new ApiError(409, "QUOTE_USED") : new ApiError(410, "QUOTE_EXPIRED");
}

/** Hesapsız kayıtta ad, e-posta ve telefonun üçü de aynıysa aynı müşteri sayılır. Hesabı olan müşteriye kendiliğinden bağlanmaz (EC-18). */
async function customerFor(tx: Tx, { name, email, phone, locale }: BookingInput): Promise<string> {
  const same = await tx.customer.findFirst({ where: { userId: null, anonymizedAt: null, phone, email: { equals: email, mode: "insensitive" }, name: { equals: name, mode: "insensitive" } }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return same?.id ?? (await tx.customer.create({ data: { name, email: email.toLowerCase(), phone, locale } })).id;
}

/** Girişli müşterinin başvurusu hesabına yazılır. Boş telefon bu başvurudan tamamlanır. */
async function memberCustomer(tx: Tx, userId: string, phone: string): Promise<string> {
  const customer = await tx.customer.findUniqueOrThrow({ where: { userId }, select: { id: true, phone: true } });
  if (!customer.phone) await tx.customer.update({ where: { id: customer.id }, data: { phone, revision: { increment: 1 } } });
  return customer.id;
}

/** BR-07: tek PENDING kayıt, tek alındı iletisi ve yöneticiye tek görev. Araç ayrılmaz, ödeme başlamaz. */
export async function createBooking(tx: Tx, secret: string, input: BookingInput, userId?: string): Promise<string> {
  const { quoteId, termsVersion, name, email, phone, locale, paymentChoice, inVehicleMethod } = input;
  if (termsVersion !== TERMS_VERSION) throw new ApiError(409, "TERMS_CHANGED");
  await consumeQuote(tx, quoteId);
  const quote = await tx.quote.findUniqueOrThrow({ where: { id: quoteId }, include: quoteRides });
  // AC-09: saat gösterimi açıkken hesap ile gönderim arasında dolan saat kabul edilmez; müşteri yakın saatlerden seçer.
  if ((await currentOperation(tx)).showAvailability) {
    const jobs = quote.rides.map(jobOf);
    const [taken] = await findConflicts(tx as Db, currentDrive(), jobs);
    if (taken) throw new ApiError(409, "TIME_TAKEN", { ride: taken.ride, starts: await nearestStarts(tx as Db, currentDrive(), jobs[taken.ride]!, 4, { earliest: Date.now() + (await currentOperation(tx)).minimumNoticeMinutes * 60_000 }) });
  }
  const booking = await tx.booking.create({
    data: {
      ref: await nextRef(tx, "booking"),
      customerId: userId ? await memberCustomer(tx, userId, phone) : await customerFor(tx, input),
      initialQuoteId: quoteId,
      contactName: name,
      contactEmail: email.toLowerCase(),
      contactPhone: phone,
      locale,
      termsVersion,
      acceptedAt: new Date(),
      paymentChoice,
      inVehicleMethod,
      rides: { create: quote.rides.map(({ id, seq, pickupAt }) => ({ seq, acceptedQuoteRideId: id, pickupAt })) },
    },
  });
  const tokenId = await issueViewToken(tx, secret, booking.id, quote.rides.map((ride) => ride.pickupAt));
  await notifyStaff(tx, booking.id, "booking.requested");
  await enqueue(tx, { eventKey: `booking-received:${booking.id}`, type: "booking.received", payload: { bookingId: booking.id, tokenId } });
  const operation = await tx.operationSetting.findFirst({ orderBy: { version: "desc" }, select: { adminEmailEnabled: true } });
  if (operation?.adminEmailEnabled) await enqueue(tx, { eventKey: `booking-requested:${booking.id}`, type: "booking.requested", payload: { bookingId: booking.id } });
  return tokenId;
}

export function issueViewToken(tx: Tx, secret: string, bookingId: string, pickups: Date[]) {
  const last = Math.max(Date.now(), ...pickups.map((at) => at.getTime()));
  return issueToken(tx, secret, { bookingId, purpose: "BOOKING_VIEW", expiresAt: new Date(last + VIEW_DAYS * DAY) });
}

/** Yinelenen başvuru da aynı yanıtı alır. */
export async function bookingReceipt(db: Db, secret: string, tokenId: string) {
  const { booking } = await db.actionToken.findUniqueOrThrow({ where: { id: tokenId }, select: { booking: { select: { ref: true, status: true } } } });
  return { ref: booking.ref, status: booking.status, token: tokenFor(secret, tokenId) };
}

/** Bilinmeyen bağlantı hep aynı yanıtı alır; süresi biten ayrıca söylenir ama rezervasyon bilgisi verilmez. */
export async function readViewToken(db: Pick<Tx, "actionToken">, token: string): Promise<string> {
  const found = await db.actionToken.findUnique({ where: { digest: sha256(token) }, select: { bookingId: true, purpose: true, expiresAt: true, revokedAt: true } });
  if (!found || found.purpose !== "BOOKING_VIEW" || found.revokedAt) throw new ApiError(404, "LINK_UNKNOWN");
  if (found.expiresAt <= new Date()) throw new ApiError(410, "LINK_EXPIRED");
  return found.bookingId;
}

export const bookingDetail = { rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: { include: quoteRides.rides.include } } } } satisfies Prisma.BookingInclude;

/** Misafirin kendi başvurusu. Telefon, iç not ve karar veren kişi yanıtta yoktur. */
export const viewBooking = async (db: Db, token: string) => viewBookingById(db, await readViewToken(db, token));

/** Çağıran sahipliği önceden denetler. */
export async function viewBookingById(db: Db, id: string) {
  const booking = await db.booking.findUniqueOrThrow({ where: { id }, include: { ...withMoney, documents: { orderBy: { issuedAt: "asc" } }, proposals: { orderBy: { createdAt: "desc" }, take: 1, include: { quote: { include: quoteRides } } } } });
  const [proposal] = booking.proposals;
  const offered = proposal && { ACTIVE: booking.status === "ALTERNATIVE_PROPOSED", DECLINED: true, EXPIRED: booking.status === "EXPIRED" }[proposal.status as "ACTIVE"];
  const [cancellations, balances, now] = [await cancellationsOf(db, booking.id), moneyOf(booking).balances, new Date()];
  const withdrawn = booking.status === "CANCELLED" && booking.rides.every((ride) => ride.status === "NOT_ACCEPTED");
  return {
    ref: booking.ref,
    status: withdrawn ? ("WITHDRAWN" as const) : booking.status,
    email: booking.contactEmail,
    paymentChoice: booking.paymentChoice,
    inVehicleMethod: booking.inVehicleMethod,
    reason: booking.customerReason,
    payment: { state: moneyOf(booking).state, openCents: moneyOf(booking).openCents },
    documents: booking.documents.map(documentView),
    rides: booking.rides.map((ride, index) => ({
      ...rideView(ride.acceptedQuoteRide),
      id: ride.id,
      status: ride.status,
      paidCents: balances[index]!.paidCents,
      /** Çevrim içi iptal yalnız alış saatine kadar açıktır. */
      cancellable: ride.status === "CONFIRMED" && ride.pickupAt > now,
      free: isFree(ride.acceptedQuoteRide, now),
      cancellation: cancellations.get(ride.id) ?? null,
    })),
    totalCents: booking.rides.reduce((sum, ride) => sum + ride.acceptedQuoteRide.grossCents, 0),
    /** Karar bekleyen, reddedilen veya süresi biten son öneri. */
    proposal: offered ? { id: proposal.id, open: proposal.status === "ACTIVE" && proposal.expiresAt > new Date(), expiresAt: proposal.expiresAt.toISOString(), message: proposal.message, rides: proposal.quote.rides.map(rideView), totalCents: proposal.quote.totalCents } : null,
  };
}
export type BookingView = Awaited<ReturnType<typeof viewBookingById>>;

/** Karardan önce ücretsiz geri çekme. İkinci deneme aynı sonucu verir ve yeni ileti üretmez. */
export async function withdrawBooking(db: Db, token: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const id = await readViewToken(tx, token);
    await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id }, select: { status: true, rides: { select: { status: true } } } });
    if (booking.status === "CANCELLED" && booking.rides.every((ride) => ride.status === "NOT_ACCEPTED")) return;
    if (booking.status !== "PENDING" && booking.status !== "ALTERNATIVE_PROPOSED") throw new ApiError(409, "ALREADY_DECIDED");
    await closeProposal(tx, id, "WITHDRAWN");
    await tx.booking.update({ where: { id }, data: { status: "CANCELLED", decidedAt: new Date(), revision: { increment: 1 } } });
    await tx.ride.updateMany({ where: { bookingId: id }, data: { status: "NOT_ACCEPTED" } });
    // Karar bekleyen iş kalmadı.
    await tx.notification.updateMany({ where: { bookingId: id, kind: "booking.requested", readAt: null }, data: { readAt: new Date() } });
    await enqueue(tx, { eventKey: `booking-withdrawn:${id}`, type: "booking.withdrawn", payload: { bookingId: id } });
    await enqueue(tx, { eventKey: `booking-withdrawn-office:${id}`, type: "booking.withdrawn_office", payload: { bookingId: id } });
  });
}

/** Referans ve e-posta birlikte doğruysa yeni bağlantı başvurudaki adrese gider. Sonuç istekten anlaşılmaz. */
export async function renewViewLink(tx: Tx, secret: string, input: { reference: string; email: string }): Promise<string> {
  const booking = await tx.booking.findFirst({
    where: { ref: { equals: input.reference, mode: "insensitive" }, contactEmail: { equals: input.email, mode: "insensitive" } },
    select: { id: true, rides: { select: { pickupAt: true } } },
  });
  if (!booking) return "none";
  const tokenId = await issueViewToken(tx, secret, booking.id, booking.rides.map((ride) => ride.pickupAt));
  await enqueue(tx, { eventKey: `booking-link:${tokenId}`, type: "booking.link", payload: { bookingId: booking.id, tokenId } });
  return tokenId;
}
