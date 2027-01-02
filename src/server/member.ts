import type { Locale, Prisma, Theme } from "@/generated/prisma/client";
import { addDays, today } from "@/domain/local-time";
import { tokenFor } from "@/server/action-token";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import type { Member } from "@/server/auth/member";
import { viewBookingById } from "@/server/bookings";
import type { Db } from "@/server/db";
import { documentView } from "@/server/documents";
import { enqueue } from "@/server/outbox";
import { currentLink, moneyOf, withMoney } from "@/server/payments";
import { quoteRides } from "@/server/trips";

type Tx = Prisma.TransactionClient;
const PRIVACY_DAYS = 30;

/** Her sorgu hesabın müşteri kaydıyla süzülür; kimlik adreste değişse de başkasının kaydı okunmaz. */
const ownedBy = (userId: string) => ({ customer: { userId } }) satisfies Prisma.BookingWhereInput;
export const customerOf = (db: Pick<Tx, "customer">, userId: string) => db.customer.findUniqueOrThrow({ where: { userId } });

type RideState = "pending" | "proposed" | "confirmed" | "inProgress" | "completed" | "cancelled" | "rejected" | "withdrawn" | "expired";
export type RideGroup = "upcoming" | "requests" | "past";
const closed = { REJECTED: "rejected", DECLINED: "withdrawn", EXPIRED: "expired" } as Record<string, RideState>;
const groupOf = (status: RideState): RideGroup => (status === "confirmed" || status === "inProgress" ? "upcoming" : status === "pending" || status === "proposed" ? "requests" : "past");

export async function listMemberRides(db: Db, userId: string) {
  const bookings = await db.booking.findMany({ where: ownedBy(userId), include: { ...withMoney, proposals: { where: { status: "ACTIVE" }, include: { quote: { include: quoteRides } } } } });
  const now = new Date();
  return bookings
    .flatMap((booking) => {
      const offer = booking.proposals.find((item) => item.expiresAt > now);
      const { state, openCents } = moneyOf(booking);
      return booking.rides.map((ride, index) => {
        const quote = ride.acceptedQuoteRide;
        const offered = offer?.quote.rides[index];
        const status: RideState =
          ride.status === "PENDING"
            ? booking.status === "ALTERNATIVE_PROPOSED" ? (offer ? "proposed" : "expired") : "pending"
            : ride.status === "NOT_ACCEPTED" ? (closed[booking.status] ?? "withdrawn") : ({ CONFIRMED: "confirmed", IN_PROGRESS: "inProgress", COMPLETED: "completed", CANCELLED: "cancelled" } as const)[ride.status];
        const pickupAt = offered?.pickupAt ?? ride.pickupAt;
        const shown = offered ?? quote;
        return {
          id: ride.id,
          bookingId: booking.id,
          ref: booking.ref,
          kind: (quote.breakdown as { kind?: "OUT" | "RETURN" | "EXTRA" }).kind ?? "OUT",
          status,
          group: groupOf(status),
          payment: state,
          payable: booking.paymentChoice === "ONLINE" && openCents > 0 && ["onlineDue", "failed"].includes(state),
          pickupAt: pickupAt.toISOString(),
          endsAt: new Date(pickupAt.getTime() + shown.seconds * 1000).toISOString(),
          askedAt: ride.pickupAt.toISOString(),
          answerBefore: offer?.expiresAt.toISOString() ?? null,
          from: quote.stops[0]!.label,
          to: quote.stops.at(-1)!.label,
          seconds: shown.seconds,
          grossCents: shown.grossCents,
          freeUntil: quote.freeUntil.toISOString(),
          limitCents: quote.visibleLimitCents,
        };
      });
    })
    .sort((a, b) => a.pickupAt.localeCompare(b.pickupAt));
}
export type MemberRide = Awaited<ReturnType<typeof listMemberRides>>[number];

/** Yolculuk ayrıntısı, misafir bağlantısıyla aynı görünümü ve aynı eylemleri kullanır. */
export async function memberBooking(db: Db, secret: string, userId: string, id: string) {
  const booking = await db.booking.findFirst({ where: { id, ...ownedBy(userId) }, select: { id: true } });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  return { booking: await viewBookingById(db, id), token: tokenFor(secret, await currentLink(db, secret, id, "BOOKING_VIEW")) };
}

export async function listMemberDocuments(db: Db, userId: string) {
  const documents = await db.document.findMany({ where: { booking: ownedBy(userId) }, orderBy: [{ issuedAt: "desc" }, { number: "desc" }], include: { booking: { select: { id: true, ref: true } }, previousDocument: { select: { number: true } } } });
  return documents.map((item) => ({ ...documentView(item), bookingId: item.booking.id, ref: item.booking.ref, previous: item.previousDocument?.number ?? null }));
}
export type MemberDocument = Awaited<ReturnType<typeof listMemberDocuments>>[number];

/** Belge başkasına aitse yokmuş gibi yanıtlanır. */
export async function ownDocument(db: Pick<Db, "document">, userId: string, id: string) {
  const document = await db.document.findFirst({ where: { id, booking: ownedBy(userId) }, select: { id: true, type: true, bookingId: true, rideId: true } });
  if (!document) throw new ApiError(404, "NOT_FOUND");
  return document;
}

const resendTypes = { INVOICE: "payment.received", RIDE_RECEIPT: "ride.completed", CREDIT_NOTE: "refund.completed" } as const;
/** Belge, ilk gönderildiği iletiyle yeniden rezervasyondaki adrese gider. */
export async function mailDocument(tx: Tx, userId: string, id: string): Promise<string> {
  const { type, bookingId, rideId } = await ownDocument(tx, userId, id);
  await enqueue(tx, { eventKey: `document-again:${id}:${crypto.randomUUID()}`, type: resendTypes[type], payload: { bookingId, documentId: id, ...(rideId && { rideId }), again: true } });
  return id;
}

/** Hesapla aynı doğrulanmış adresle, hesapsız verilmiş rezervasyonlar. */
const guestBookings = (email: string) => ({ contactEmail: { equals: email, mode: "insensitive" }, customer: { userId: null, anonymizedAt: null } }) satisfies Prisma.BookingWhereInput;
export const countGuestBookings = (db: Db, member: Pick<Member, "email">) => db.booking.count({ where: guestBookings(member.email) });

/** Yalnız müşteri isteyince bağlanır. Misafir müşteri kaydındaki başka adresli rezervasyonlar yerinde kalır. */
export async function claimGuestBookings(tx: Tx, actor: StaffActor, member: Pick<Member, "id" | "email">): Promise<string> {
  const user = await tx.user.findUniqueOrThrow({ where: { id: member.id }, select: { email: true, emailVerified: true } });
  if (!user.emailVerified) throw new ApiError(403, "FORBIDDEN");
  const customer = await customerOf(tx, member.id);
  const { count } = await tx.booking.updateMany({ where: guestBookings(user.email), data: { customerId: customer.id } });
  await audit(tx, actor, { action: "account.bookings_linked", targetType: "customer", targetId: customer.id, after: { count } });
  return customer.id;
}

export interface ProfileInput {
  name: string;
  phone: string;
}
/** Kabul edilmiş rezervasyonlardaki iletişim bilgisi değişmez. */
export async function updateProfile(tx: Tx, actor: StaffActor, { name, phone }: ProfileInput): Promise<string> {
  await tx.user.update({ where: { id: actor.id }, data: { name, revision: { increment: 1 } } });
  const { id } = await tx.customer.update({ where: { userId: actor.id }, data: { name, phone, revision: { increment: 1 } } });
  await audit(tx, actor, { action: "account.updated", targetType: "user", targetId: actor.id });
  return id;
}

export async function savePreferences(db: Db, userId: string, input: { locale?: Locale; theme?: Theme; reminderEmails?: boolean }): Promise<void> {
  await db.user.update({ where: { id: userId }, data: input });
  if (input.locale) await db.customer.updateMany({ where: { userId }, data: { locale: input.locale } });
}

export const openExport = (db: Pick<Tx, "privacyRequest">, customerId: string) => db.privacyRequest.findFirst({ where: { customerId, kind: "EXPORT", status: { in: ["RECEIVED", "VERIFIED"] } }, select: { id: true, createdAt: true } });

/** Açık istek varken ikincisi oluşmaz. */
export async function requestExport(tx: Tx, member: Pick<Member, "id" | "email">): Promise<string> {
  await tx.$queryRaw`SELECT id FROM customers WHERE user_id = ${member.id}::uuid FOR UPDATE`;
  const customer = await customerOf(tx, member.id);
  const open = await openExport(tx, customer.id);
  if (open) return open.id;
  return privacyRequest(tx, { customerId: customer.id, email: member.email, kind: "EXPORT", status: "VERIFIED" });
}

async function privacyRequest(tx: Tx, data: { customerId: string; email: string; kind: "EXPORT" | "ERASURE"; status: "VERIFIED" }): Promise<string> {
  const { id } = await tx.privacyRequest.create({ data: { ...data, dueAt: new Date(`${addDays(today(), PRIVACY_DAYS)}T12:00:00Z`) } });
  await enqueue(tx, { eventKey: `privacy:${id}`, type: "privacy.requested", payload: { privacyRequestId: id } });
  return id;
}

export const countConfirmed = (db: Db, userId: string) => db.ride.count({ where: { status: { in: ["CONFIRMED", "IN_PROGRESS"] }, booking: ownedBy(userId) } });

/**
 * Giriş bilgisi hemen silinir. Rezervasyon ve faturalar saklama süresi için kalır; geri kalan kişisel veriyi
 * işletme, açılan silme isteğinden sonuçlandırır. Onaylı yolculuklar e-postadaki bağlantıyla sürer.
 */
export async function deleteAccount(tx: Tx, actor: StaffActor, member: Pick<Member, "id" | "email">): Promise<string> {
  const { id } = member;
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
  const customer = await customerOf(tx, id);
  await tx.customer.update({ where: { id: customer.id }, data: { userId: null, revision: { increment: 1 } } });
  await privacyRequest(tx, { customerId: customer.id, email: member.email, kind: "ERASURE", status: "VERIFIED" });
  await tx.notification.deleteMany({ where: { userId: id } });
  await tx.pushSubscription.deleteMany({ where: { userId: id } });
  await tx.session.deleteMany({ where: { userId: id } });
  await tx.account.deleteMany({ where: { userId: id } });
  await audit(tx, { ...actor, label: "–" }, { action: "account.deleted", targetType: "user", targetId: id });
  // Değişmez geçmişte yalnız ad silinir; veritabanı buna yalnız bu işlemde izin verir.
  await tx.$executeRaw`SELECT set_config('easygo.privacy_erasure', 'on', true)`;
  await tx.auditLog.updateMany({ where: { actorId: id }, data: { actorLabel: "–" } });
  await tx.$executeRaw`SELECT set_config('easygo.privacy_erasure', 'off', true)`;
  await tx.user.update({ where: { id }, data: { name: "–", email: `${id}@deleted.invalid`, status: "DISABLED", disabledAt: new Date(), revision: { increment: 1 } } });
  return id;
}

export async function listInbox(db: Db, userId: string, limit = 50) {
  const rows = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: limit, include: { booking: { select: { id: true, ref: true } } } });
  return rows.map(({ id, kind, readAt, createdAt, booking }) => ({ id, kind, read: readAt !== null, at: createdAt.toISOString(), bookingId: booking?.id ?? null, ref: booking?.ref ?? "" }));
}
export type InboxItem = Awaited<ReturnType<typeof listInbox>>[number];
export const countUnread = (db: Db, userId: string) => db.notification.count({ where: { userId, readAt: null } });
export const markRead = (db: Db, userId: string) => db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });

/** Müşteriye giden iletiler hesabın bildirim listesinde de görünür. */
const inboxKinds = ["booking.received", "booking.confirmed", "booking.proposed", "booking.rejected", "booking.expired", "booking.withdrawn", "payment.received", "payment.link", "payment.open", "ride.completed", "ride.cancelled", "ride.moved", "cancellation.decided", "refund.completed", "dispute.resolved"];
/** Teslimat başına tek bildirim; yinelenen olay ikinci satır üretmez. */
export async function notifyMember(db: Db, event: { id: string; type: string; payload: unknown }): Promise<void> {
  const { bookingId, again } = (event.payload ?? {}) as { bookingId?: string; again?: boolean };
  if (!bookingId || again || !inboxKinds.includes(event.type)) return;
  const booking = await db.booking.findUnique({ where: { id: bookingId }, select: { customer: { select: { userId: true } } } });
  const delivery = await db.delivery.findFirst({ where: { outboxId: event.id, channel: "EMAIL", status: { in: ["SENT", "DELIVERED"] } }, select: { id: true } });
  if (!booking?.customer.userId || !delivery) return;
  await db.notification.createMany({ data: [{ userId: booking.customer.userId, deliveryId: delivery.id, kind: event.type, bookingId }], skipDuplicates: true });
}

export async function savePush(db: Db, userId: string, input: { endpoint: string; p256dh: string; auth: string; userAgent: string | null }): Promise<void> {
  // Aynı tarayıcıda hesap değişirse kayıt yeni hesaba geçer; eski hesap bu cihaza bildirim göndermez.
  await db.pushSubscription.upsert({ where: { endpoint: input.endpoint }, create: { userId, ...input }, update: { userId, ...input, disabledAt: null } });
}
export const removePush = (db: Db, userId: string, endpoint: string) => db.pushSubscription.deleteMany({ where: { userId, endpoint } });

export async function listPrivacyRequests(db: Db) {
  const rows = await db.privacyRequest.findMany({ where: { status: { in: ["RECEIVED", "VERIFIED"] } }, orderBy: { dueAt: "asc" }, include: { customer: { select: { id: true, name: true } } } });
  return rows.map(({ id, kind, email, dueAt, createdAt, customer }) => ({ id, kind, email, name: customer?.name ?? email, customerId: customer?.id ?? null, dueAt: dueAt.toISOString(), at: createdAt.toISOString() }));
}
export type PrivacyRow = Awaited<ReturnType<typeof listPrivacyRequests>>[number];

export async function completePrivacyRequest(tx: Tx, actor: StaffActor, id: string, note: string): Promise<string> {
  const { count } = await tx.privacyRequest.updateMany({ where: { id, status: { in: ["RECEIVED", "VERIFIED"] } }, data: { status: "COMPLETED", completedAt: new Date(), handledById: actor.id, note } });
  if (!count) throw new ApiError(409, "ALREADY_DECIDED");
  await audit(tx, actor, { action: "privacy.completed", targetType: "customer", targetId: id });
  return id;
}
