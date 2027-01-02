import type { DocumentType, Prisma } from "@/generated/prisma/client";
import { addDays, addMonths, today, toLocal } from "@/domain/local-time";
import type { PaymentState } from "@/domain/payment";
import { includedVat } from "@/domain/pricing";
import { ApiError } from "@/server/api-error";
import { audit, type StaffActor } from "@/server/audit";
import type { Db } from "@/server/db";
import { documentView } from "@/server/documents";
import { enqueue } from "@/server/outbox";
import { moneyOf, withMoney } from "@/server/payments";
import { dayStart } from "@/server/requests";

type Tx = Prisma.TransactionClient;
export const PAGE_SIZE = 20;

const moneyRows = { ...withMoney, documents: { orderBy: { issuedAt: "desc" } } } satisfies Prisma.BookingInclude;

const groupOf = ({ state, openCents }: { state: PaymentState; openCents: number }) => (state === "review" ? "review" : openCents > 0 ? "open" : state === "paid" ? "paid" : null);

/** Onaylanan her rezervasyonun tahsilat durumu; bekleyen borçlar önce gelir. */
export async function listPayments(db: Db, { search, state, month, page }: { search: string; state: "open" | "review" | "paid" | null; month: string | null; page: number }) {
  const contains = { contains: search, mode: "insensitive" as const };
  const bookings = await db.booking.findMany({
    where: {
      OR: [{ status: { in: ["CONFIRMED", "COMPLETED"] } }, { settlements: { some: {} } }, { paymentReviews: { some: { status: "OPEN" } } }],
      ...(search && { AND: [{ OR: [{ ref: contains }, { contactName: contains }, { documents: { some: { number: contains } } }] }] }),
      ...(month && { rides: { some: { pickupAt: { gte: dayStart(`${month}-01`), lt: dayStart(addMonths(`${month}-01`, 1)) } } } }),
    },
    include: moneyRows,
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  const all = bookings.map((booking) => {
    const { state: current, openCents, paidCents } = moneyOf(booking);
    return {
      id: booking.id,
      ref: booking.ref,
      customer: booking.contactName,
      pickupAt: booking.rides[0]!.pickupAt.toISOString(),
      choice: booking.paymentChoice,
      inVehicleMethod: booking.inVehicleMethod,
      state: current,
      totalCents: booking.rides.reduce((sum, ride) => sum + ride.acceptedQuoteRide.grossCents, 0),
      openCents,
      paidCents,
      invoices: booking.documents.filter((document) => document.type === "INVOICE").map(documentView),
    };
  });
  const rows = all.filter((row) => !state || groupOf(row) === state).sort((a, b) => Number(a.openCents === 0) - Number(b.openCents === 0) || a.pickupAt.localeCompare(b.pickupAt));
  const counts = { open: 0, review: 0, paid: 0 };
  for (const row of all) {
    const group = groupOf(row);
    if (group) counts[group] += 1;
  }
  return { rows: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: rows.length, counts, openCents: all.reduce((sum, row) => sum + row.openCents, 0) };
}
export type PaymentRow = Awaited<ReturnType<typeof listPayments>>["rows"][number];

/** Bir rezervasyonun bütün mali kaydı. */
export async function bookingFinance(db: Db, id: string) {
  const booking = await db.booking.findUnique({
    where: { id },
    include: {
      ...moneyRows,
      paymentAttempts: { orderBy: { createdAt: "desc" } },
      settlements: { orderBy: { receivedAt: "asc" }, include: { recordedBy: { select: { name: true } }, allocations: true } },
      paymentReviews: { orderBy: { createdAt: "desc" }, include: { resolvedBy: { select: { name: true } } } },
    },
  });
  if (!booking) throw new ApiError(404, "NOT_FOUND");
  const money = moneyOf({ ...booking, paymentReviews: booking.paymentReviews.filter((item) => item.status === "OPEN") });
  return {
    id,
    ref: booking.ref,
    status: booking.status,
    customer: { name: booking.contactName, email: booking.contactEmail, phone: booking.contactPhone },
    choice: booking.paymentChoice,
    inVehicleMethod: booking.inVehicleMethod,
    state: money.state,
    openCents: money.openCents,
    paidCents: money.paidCents,
    totalCents: booking.rides.reduce((sum, ride) => sum + ride.acceptedQuoteRide.grossCents, 0),
    rides: booking.rides.map((ride, index) => {
      const stops = ride.acceptedQuoteRide.stops;
      return { id: ride.id, status: ride.status, pickupAt: ride.pickupAt.toISOString(), from: stops[0]!.label, to: stops.at(-1)!.label, grossCents: money.balances[index]!.grossCents, paidCents: money.balances[index]!.paidCents, openCents: money.balances[index]!.openCents };
    }),
    settlements: booking.settlements.map((item) => ({ id: item.id, method: item.method, amountCents: item.amountCents, terminalRef: item.terminalRef, recordedBy: item.recordedBy?.name ?? null, receivedAt: item.receivedAt.toISOString(), parts: item.allocations.map(({ rideId, amountCents }) => ({ rideId, amountCents })) })),
    attempts: booking.paymentAttempts.map((item) => ({ id: item.id, status: item.status, amountCents: item.expectedCents, createdAt: item.createdAt.toISOString(), providerId: item.providerPaymentId })),
    reviews: booking.paymentReviews.map(reviewView),
    documents: booking.documents.map(documentView),
  };
}
export type BookingFinance = Awaited<ReturnType<typeof bookingFinance>>;

const reviewView = (item: Prisma.PaymentReviewGetPayload<{ include: { resolvedBy: { select: { name: true } } } }>) => ({
  id: item.id,
  kind: item.kind,
  open: item.status === "OPEN",
  receivedCents: item.receivedCents,
  currency: item.currency,
  providerId: item.detail,
  resolution: item.resolution,
  resolvedBy: item.resolvedBy?.name ?? null,
  createdAt: item.createdAt.toISOString(),
});

const reviewDetail = { resolvedBy: { select: { name: true } }, booking: { select: { id: true, ref: true, contactName: true } }, paymentAttempt: { select: { expectedCents: true } } } satisfies Prisma.PaymentReviewInclude;
const reviewRow = (item: Prisma.PaymentReviewGetPayload<{ include: typeof reviewDetail }>) => ({ ...reviewView(item), expectedCents: item.paymentAttempt?.expectedCents ?? null, booking: item.booking && { id: item.booking.id, ref: item.booking.ref, customer: item.booking.contactName } });

/** Kontrol bekleyen ödemeler. Rezervasyonu bulunmayan ödeme de listededir. */
export const listReviews = async (db: Db) => (await db.paymentReview.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 100, include: reviewDetail })).map(reviewRow);
export type ReviewRow = Awaited<ReturnType<typeof listReviews>>[number];

export async function getReview(db: Db, id: string) {
  const item = await db.paymentReview.findUnique({ where: { id }, include: reviewDetail });
  if (!item) throw new ApiError(404, "NOT_FOUND");
  return reviewRow(item);
}

export async function listDocuments(db: Db, { search, type, month, page }: { search: string; type: DocumentType | null; month: string | null; page: number }) {
  const contains = { contains: search, mode: "insensitive" as const };
  const where: Prisma.DocumentWhereInput = {
    ...(type && { type }),
    ...(month && { issuedAt: { gte: dayStart(`${month}-01`), lt: dayStart(addMonths(`${month}-01`, 1)) } }),
    ...(search && { OR: [{ number: contains }, { booking: { ref: contains } }, { booking: { contactName: contains } }] }),
  };
  const [total, rows] = await Promise.all([db.document.count({ where }), db.document.findMany({ where, orderBy: [{ issuedAt: "desc" }, { number: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { booking: { select: { id: true, ref: true, contactName: true } } } })]);
  return { total, rows: rows.map((row) => ({ ...documentView(row), bookingId: row.booking.id, ref: row.booking.ref, customer: row.booking.contactName })) };
}
export type DocumentRow = Awaited<ReturnType<typeof listDocuments>>["rows"][number];

const inVehicle = ["CASH", "POS"] as const;
const endOf = (date: string) => dayStart(addDays(date, 1));

/** Kapanışa giren tahsilatlar: o günün ve önceki günlerden kapanmamış kalanların tamamı. Kapanıştan sonra alınan para sonraki kapanışa geçer. */
const unclosed = (db: Pick<Tx, "settlement">, date: string) =>
  db.settlement.findMany({ where: { dayClosingId: null, method: { in: [...inVehicle] }, receivedAt: { lt: endOf(date) } }, orderBy: { receivedAt: "asc" }, include: { booking: { select: { id: true, ref: true } }, recordedBy: { select: { name: true } } } });

const sum = (rows: { method: string; amountCents: number }[], method: string) => rows.filter((row) => row.method === method).reduce((total, row) => total + row.amountCents, 0);

export async function dayOverview(db: Db, date: string) {
  const day = new Date(date);
  const closing = await db.dayClosing.findUnique({ where: { businessDate: day }, include: { closedBy: { select: { name: true } } } });
  const rows = closing ? await db.settlement.findMany({ where: { dayClosingId: closing.id }, orderBy: { receivedAt: "asc" }, include: { booking: { select: { id: true, ref: true } }, recordedBy: { select: { name: true } } } }) : await unclosed(db, date);
  const online = await db.settlement.aggregate({ where: { method: "ONLINE", receivedAt: { gte: dayStart(date), lt: endOf(date) } }, _sum: { amountCents: true }, _count: true });
  return {
    date,
    online: { cents: online._sum.amountCents ?? 0, count: online._count },
    rows: rows.map((row) => ({ id: row.id, bookingId: row.booking.id, ref: row.booking.ref, method: row.method, amountCents: row.amountCents, terminalRef: row.terminalRef, receivedAt: row.receivedAt.toISOString(), recordedBy: row.recordedBy?.name ?? null })),
    cashCents: sum(rows, "CASH"),
    posCents: sum(rows, "POS"),
    closing: closing && { expectedCents: closing.expectedCashCents, countedCents: closing.countedCashCents, differenceCents: closing.differenceCents, posCents: closing.posTotalCents, explanation: closing.explanation, closedBy: closing.closedBy.name, closedAt: closing.closedAt.toISOString() },
  };
}
export type DayOverview = Awaited<ReturnType<typeof dayOverview>>;

/** expectedCents kullanıcının gördüğü toplamdır; araya tahsilat girdiyse sayım yeniden yapılır. */
export async function closeDay(tx: Tx, actor: StaffActor, input: { date: string; countedCents: number; expectedCents: number; explanation: string | null }): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('easygo:day-closing'))`;
  if (input.date > today()) throw new ApiError(422, "INVALID_INPUT", { field: "date" });
  const businessDate = new Date(input.date);
  if (await tx.dayClosing.findUnique({ where: { businessDate }, select: { id: true } })) throw new ApiError(409, "DAY_CLOSED");
  const rows = await unclosed(tx, input.date);
  const expected = sum(rows, "CASH");
  if (expected !== input.expectedCents) throw new ApiError(412, "STALE");
  const difference = input.countedCents - expected;
  if (difference !== 0 && !input.explanation) throw new ApiError(422, "INVALID_INPUT", { field: "explanation" });
  const closing = await tx.dayClosing.create({ data: { businessDate, expectedCashCents: expected, countedCashCents: input.countedCents, differenceCents: difference, posTotalCents: sum(rows, "POS"), explanation: input.explanation, closedById: actor.id } });
  await tx.settlement.updateMany({ where: { id: { in: rows.map((row) => row.id) }, dayClosingId: null }, data: { dayClosingId: closing.id } });
  await audit(tx, actor, { action: "day.closed", targetType: "day", targetId: closing.id, after: { date: input.date, expectedCents: expected, countedCents: input.countedCents }, reason: input.explanation ?? undefined });
  return closing.id;
}

export const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
export const localToday = () => toLocal(new Date().toISOString()).date;

/** Kayıtlı belge yeniden gönderilir; yeni belge veya numara oluşmaz. */
export async function resendDocument(tx: Tx, actor: StaffActor, id: string): Promise<string> {
  const document = await tx.document.findUnique({ where: { id }, select: { bookingId: true, type: true, number: true } });
  if (!document) throw new ApiError(404, "NOT_FOUND");
  await enqueue(tx, { eventKey: `document-again:${crypto.randomUUID()}`, type: { INVOICE: "payment.received", RIDE_RECEIPT: "ride.completed", CREDIT_NOTE: "refund.completed" }[document.type], payload: { bookingId: document.bookingId, documentId: id } });
  await audit(tx, actor, { action: "document.resent", targetType: "booking", targetId: document.bookingId, after: { number: document.number } });
  return id;
}

export async function getDocument(db: Db, id: string) {
  const document = await db.document.findUnique({
    where: { id },
    include: {
      settlement: { include: { allocations: { select: { rideId: true, amountCents: true } } } },
      refund: { select: { rideId: true } },
      previousDocument: { select: { id: true, number: true } },
      booking: { select: { id: true, ref: true, contactName: true, contactEmail: true, rides: { orderBy: { seq: "asc" }, select: { id: true, pickupAt: true, acceptedQuoteRide: { select: { metres: true, stops: { orderBy: { seq: "asc" }, select: { label: true } } } } } } } },
    },
  });
  if (!document) throw new ApiError(404, "NOT_FOUND");
  const mails = await db.outboxEvent.findMany({ where: { payload: { path: ["documentId"], equals: id } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, createdAt: true, status: true, deliveries: { select: { target: true, status: true, sentAt: true } } } });
  const amounts = new Map(document.settlement?.allocations.map((part) => [part.rideId, part.amountCents]) ?? [[(document.rideId ?? document.refund?.rideId)!, document.totalCents]]);
  const sign = document.type === "CREDIT_NOTE" ? -1 : 1;
  return {
    ...documentView(document),
    vatBps: document.vatBps,
    vatCents: sign * includedVat(document.totalCents, document.vatBps),
    method: document.settlement?.method ?? null,
    previous: document.previousDocument,
    booking: { id: document.booking.id, ref: document.booking.ref, customer: document.booking.contactName, email: document.booking.contactEmail },
    lines: document.booking.rides
      .filter((ride) => amounts.has(ride.id))
      .map((ride) => ({ id: ride.id, pickupAt: ride.pickupAt.toISOString(), from: ride.acceptedQuoteRide.stops[0]!.label, to: ride.acceptedQuoteRide.stops.at(-1)!.label, metres: ride.acceptedQuoteRide.metres, amountCents: sign * amounts.get(ride.id)! })),
    mails: mails.map((mail) => ({ id: mail.id, target: mail.deliveries[0]?.target ?? document.booking.contactEmail, sentAt: mail.deliveries[0]?.sentAt?.toISOString() ?? null, failed: mail.status === "FAILED" })),
  };
}
export type DocumentDetail = Awaited<ReturnType<typeof getDocument>>;
