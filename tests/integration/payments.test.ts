import { afterAll, beforeAll, expect, it } from "vitest";
import * as approve from "@/app/api/v1/admin/bookings/[id]/approve/route";
import * as link from "@/app/api/v1/admin/bookings/[id]/payment-link/route";
import * as closings from "@/app/api/v1/admin/day-closings/route";
import * as staffDocument from "@/app/api/v1/admin/documents/[id]/route";
import * as resend from "@/app/api/v1/admin/documents/[id]/resend/route";
import * as reviews from "@/app/api/v1/admin/payment-reviews/[id]/route";
import * as complete from "@/app/api/v1/admin/rides/[id]/complete/route";
import * as settle from "@/app/api/v1/admin/rides/[id]/settle/route";
import * as startRide from "@/app/api/v1/admin/rides/[id]/start/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as view from "@/app/api/v1/bookings/view/route";
import * as document from "@/app/api/v1/documents/[id]/route";
import * as start from "@/app/api/v1/payments/start/route";
import * as status from "@/app/api/v1/payments/status/[id]/route";
import * as testPage from "@/app/api/v1/payments/test/[id]/route";
import * as payView from "@/app/api/v1/payments/view/route";
import * as webhook from "@/app/api/v1/webhooks/mollie/route";
import { TERMS_VERSION } from "@/domain/contact";
import { addDays, today } from "@/domain/local-time";
import type { TripRide } from "@/domain/trip";
import { fakeCheckout } from "@/integrations/checkout";
import { fixtureLocations } from "@/integrations/locations";
import { fixtureRouter } from "@/integrations/routing";
import type { BookingView } from "@/server/bookings";
import { bookingFinance, dayOverview, listDocuments, listPayments, listReviews } from "@/server/finance";
import type { AttemptStatus, PaymentView } from "@/server/payments";
import { createQuote } from "@/server/trips";
import { runOnce } from "@/worker/runner";
import { newClient, openPanel, type Client, type Panel } from "./panel.ts";

let panel: Panel;
let admin: Client;
let crew: { vehicleId: string; driverId: string };
beforeAll(async () => {
  panel = await openPanel();
  admin = (await panel.staff("ADMIN", "Beheerder")).client;
  crew = { vehicleId: (await panel.db.vehicle.findFirstOrThrow()).resourceId, driverId: (await panel.db.driver.findFirstOrThrow()).resourceId };
});
afterAll(() => panel?.test.drop());

const [brink, utrecht] = ["address:baarn-brink", "address:utrecht-croeselaan"];
/** Her test kendi gününü kullanır. */
const ride = (offset: number, time: string, change: Partial<TripRide> = {}): TripRide => ({ kind: "OUT", points: [brink, utrecht], date: addDays(today(), 10 + offset), time, passengers: 2, ...change });
const guest = () => newClient();
const work = () => runOnce({ db: panel.db, mailer: panel.mailer, workerId: "test", checkRecipient: "info@example.test", appUrl: "http://localhost:47300", secret: process.env.BETTER_AUTH_SECRET! });
const mailsTo = (to: string) => panel.mailer.sent.filter((mail) => mail.to === to);

/** Onaylanmış rezervasyon; iletideki ödeme anahtarıyla birlikte. */
async function confirmed(name: string, rides: TripRide[], choice: "ONLINE" | "CASH" | "PIN" = "ONLINE") {
  const email = `${name}@example.test`;
  const quote = await createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, rides, "NL");
  const { body } = await panel.call<{ ref: string; token: string }>(bookings.POST, "POST", {
    as: guest(),
    body: { name: "Sara de Vries", phone: "06 12 34 56 78", email, locale: "NL", paymentChoice: choice === "ONLINE" ? "ONLINE" : "IN_VEHICLE", inVehicleMethod: choice === "ONLINE" ? null : choice, termsVersion: TERMS_VERSION, accepted: true, quoteId: quote.quoteId },
  });
  const booking = await panel.db.booking.findUniqueOrThrow({ where: { ref: body.ref }, include: { rides: { orderBy: { seq: "asc" } } } });
  expect((await panel.call(approve.POST, "POST", { as: admin, id: booking.id, revision: booking.revision, body: { assignments: rides.map(() => crew) } })).status).toBe(200);
  await work();
  const mail = mailsTo(email).at(-1)!;
  return { id: booking.id, ref: body.ref, email, rides: booking.rides, totalCents: quote.totalCents, viewToken: body.token, mail, token: /betalen#(\S+)/.exec(mail.text)?.[1] ?? "" };
}
const begin = (token: string) => panel.call<{ url: string }>(start.POST, "POST", { as: guest(), body: { token } });
const pay = (token: string) => panel.call<PaymentView>(payView.POST, "POST", { as: guest(), body: { token } });
const idOf = (url: string) => url.split("/").at(-1)!;
const outcome = (id: string, value: string) => panel.call<{ url: string }>(testPage.POST, "POST", { as: guest(), id, body: { outcome: value } });
const notify = (id: string) => webhook.POST(new Request("http://localhost:47300/api/v1/webhooks/mollie", { method: "POST", body: new URLSearchParams({ id }) }));
const counts = async (bookingId: string) => ({ settlements: await panel.db.settlement.count({ where: { bookingId } }), invoices: await panel.db.document.count({ where: { bookingId, type: "INVOICE" } }) });
const receive = (rideId: string, body: object, key?: string) => panel.call(settle.POST, "POST", { as: admin, id: rideId, key, body: { terminalRef: null, received: true, ...body } });

it("AC-13, EC-13, EC-29: bağlantı ödeme başlatmaz; yinelenen bildirim tek tahsilat ve tek fatura üretir", async () => {
  const booking = await confirmed("online", [ride(0, "14:00"), ride(0, "18:00", { kind: "RETURN", points: [utrecht, brink] })]);
  expect(booking.mail.subject).toBe(`Uw rit ${booking.ref} is bevestigd · betaal online`);
  expect(booking.mail.attachments).toMatchObject([{ cid: "qr@easygo" }]);
  expect((await pay(booking.token)).body).toMatchObject({ state: "onlineDue", openCents: booking.totalCents, invoices: [] });
  expect(await panel.db.paymentAttempt.count({ where: { bookingId: booking.id } })).toBe(0);

  const [first, second] = [await begin(booking.token), await begin(booking.token)];
  expect(second.body.url).toBe(first.body.url);
  const id = idOf(first.body.url);
  const attempt = await panel.db.paymentAttempt.findFirstOrThrow({ where: { bookingId: booking.id } });
  const asked = () => panel.call<AttemptStatus>(status.GET, "GET", { id: attempt.id });
  // Tarayıcının dönmesi kanıt değildir.
  expect((await asked()).body).toMatchObject({ state: "checking" });
  expect(await counts(booking.id)).toEqual({ settlements: 0, invoices: 0 });

  await fakeCheckout()!.settle(id, { status: "PAID" });
  expect((await Promise.all([notify(id), notify(id), notify(id)])).map((response) => response.status)).toEqual([200, 200, 200]);
  await notify(id);
  expect(await counts(booking.id)).toEqual({ settlements: 1, invoices: 1 });
  expect((await asked()).body).toMatchObject({ state: "paid", ref: booking.ref });
  const finance = await bookingFinance(panel.db, booking.id);
  expect(finance).toMatchObject({ state: "paid", openCents: 0, paidCents: booking.totalCents });
  expect(finance.settlements[0]!.parts.map((part) => part.amountCents)).toEqual(finance.rides.map((item) => item.grossCents));

  await work();
  await work();
  const invoice = mailsTo(booking.email).filter((mail) => mail.subject.startsWith("Betaling ontvangen"));
  expect(invoice).toHaveLength(1);
  expect(invoice[0]!.subject).toMatch(/factuur \d{4}-\d{4}$/);
  expect(invoice[0]!.attachments![0]!.content.subarray(0, 5).toString()).toBe("%PDF-");
  // Kapanan bağlantı sonucu gösterir ama yeni ödeme açmaz.
  const after = await pay(booking.token);
  expect(after.body).toMatchObject({ state: "paid", invoices: [{ ready: true }] });
  expect(await begin(booking.token)).toMatchObject({ status: 409, body: { error: { code: "ALREADY_PAID" } } });

  const file = (token: string) => panel.call(document.POST, "POST", { as: guest(), id: after.body.invoices[0]!.id, body: { token } });
  const own = await file(booking.token);
  expect([own.status, own.headers.get("content-type"), own.headers.get("cache-control")]).toEqual([200, "application/pdf", "private, no-store"]);
  const other = await confirmed("yabanci", [ride(1, "14:00")]);
  expect((await file(other.token)).status).toBe(404);
  expect((await panel.call(staffDocument.GET, "GET", { id: after.body.invoices[0]!.id })).status).toBe(401);
  expect((await panel.call(staffDocument.GET, "GET", { as: admin, id: after.body.invoices[0]!.id })).status).toBe(200);
});

it("EC-20: başarısız ödeme randevuyu bozmaz; hatırlatma borç kapanınca gönderilmez", async () => {
  const booking = await confirmed("basarisiz", [ride(2, "14:00")]);
  const first = idOf((await begin(booking.token)).body.url);
  await outcome(first, "CANCELED");
  expect((await pay(booking.token)).body.state).toBe("failed");
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ status: "CONFIRMED" });
  const reminder = { where: { eventKey: `payment-open:${booking.id}` } };
  expect((await panel.db.outboxEvent.findUniqueOrThrow(reminder)).nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);

  const second = idOf((await begin(booking.token)).body.url);
  expect(second).not.toBe(first);
  await outcome(second, "PAID");
  await panel.db.outboxEvent.update({ ...reminder, data: { nextAttemptAt: new Date(Date.now() - 60_000) } });
  await work();
  expect(await panel.db.delivery.findFirstOrThrow({ where: { outbox: reminder.where } })).toMatchObject({ status: "SKIPPED", skipReason: "NOTHING_DUE" });
  expect(mailsTo(booking.email).map((mail) => mail.subject)).not.toContain(`Uw betaling voor rit ${booking.ref} staat nog open`);
});

it("bildirim gelmezse worker sonucu kendisi öğrenir; bekleyen ödemede ikinci ödeme açılmaz", async () => {
  const booking = await confirmed("sessiz", [ride(3, "14:00")]);
  const id = idOf((await begin(booking.token)).body.url);
  await outcome(id, "PENDING");
  await panel.db.paymentAttempt.updateMany({ where: { providerPaymentId: id }, data: { createdAt: new Date(Date.now() - 2 * 60_000) } });
  await work();
  expect((await pay(booking.token)).body.state).toBe("checking");
  expect(await begin(booking.token)).toMatchObject({ status: 409, body: { error: { code: "PAYMENT_PENDING" } } });
  await fakeCheckout()!.settle(id, { status: "PAID" });
  await panel.db.paymentAttempt.updateMany({ where: { providerPaymentId: id }, data: { lastCheckedAt: new Date(Date.now() - 2 * 60_000) } });
  await work();
  expect(await counts(booking.id)).toEqual({ settlements: 1, invoices: 1 });
});

it("yanlış tutar ve geç gelen ikinci ödeme incelemeye gider, fatura oluşturmaz", async () => {
  const wrong = await confirmed("tutar", [ride(4, "14:00")]);
  const id = idOf((await begin(wrong.token)).body.url);
  await fakeCheckout()!.settle(id, { status: "PAID", amountCents: 1 });
  await notify(id);
  await notify(id);
  expect(await counts(wrong.id)).toEqual({ settlements: 0, invoices: 0 });
  expect((await pay(wrong.token)).body.state).toBe("review");
  const [review] = (await listReviews(panel.db)).filter((item) => item.booking?.ref === wrong.ref);
  expect(review).toMatchObject({ kind: "AMOUNT_MISMATCH", receivedCents: 1, expectedCents: wrong.totalCents });
  expect((await panel.call(reviews.POST, "POST", { as: admin, id: review!.id, body: { resolution: " " } })).status).toBe(400);
  expect((await panel.call(reviews.POST, "POST", { as: admin, id: review!.id, body: { resolution: "Met klant besproken" } })).status).toBe(200);
  expect((await pay(wrong.token)).body.state).toBe("onlineDue");

  // Ödeme sayfası açıkken takside ödendi; sonra çevrim içi ödeme de geldi.
  const late = await confirmed("cift", [ride(4, "18:00")]);
  const open = idOf((await begin(late.token)).body.url);
  expect((await receive(late.rides[0]!.id, { method: "CASH", amountCents: late.totalCents })).status).toBe(201);
  await fakeCheckout()!.settle(open, { status: "PAID" });
  await notify(open);
  expect(await counts(late.id)).toEqual({ settlements: 1, invoices: 1 });
  expect((await listReviews(panel.db)).find((item) => item.booking?.ref === late.ref)?.kind).toBe("DUPLICATE_PAYMENT");
});

it("AC-14, EC-14: araçta ödemeye bağlantı verilmez; yalnız gerçek tahsilat bir kez yazılır", async () => {
  const booking = await confirmed("pin", [ride(5, "14:00")], "PIN");
  expect(booking.mail.subject).toBe(`Uw rit ${booking.ref} is bevestigd · betalen in de taxi`);
  expect(booking.token).toBe("");
  expect(await begin(booking.viewToken)).toMatchObject({ status: 409, body: { error: { code: "PAY_IN_TAXI" } } });
  expect((await panel.call(link.POST, "POST", { as: admin, id: booking.id })).body.error?.code).toBe("PAY_IN_TAXI");
  const rideId = booking.rides[0]!.id;
  const amountCents = booking.totalCents;
  // Başarısız kart ödemesinin fişi ve onayı yoktur.
  expect((await receive(rideId, { method: "POS", amountCents })).body.error).toMatchObject({ code: "INVALID_INPUT", field: "terminalRef" });
  expect((await receive(rideId, { method: "POS", amountCents, terminalRef: "0042", received: false })).status).toBe(400);
  expect((await receive(rideId, { method: "POS", amountCents: amountCents + 1, terminalRef: "0042" })).body.error?.code).toBe("AMOUNT_TOO_HIGH");
  expect(await counts(booking.id)).toEqual({ settlements: 0, invoices: 0 });

  const results = await Promise.all([receive(rideId, { method: "POS", amountCents, terminalRef: "0042" }, "ayni"), receive(rideId, { method: "POS", amountCents, terminalRef: "0042" }, "ayni")]);
  expect(results.some((result) => result.status === 201)).toBe(true);
  expect((await receive(rideId, { method: "CASH", amountCents })).body.error?.code).toBe("ALREADY_PAID");
  expect(await counts(booking.id)).toEqual({ settlements: 1, invoices: 1 });
  const other = await confirmed("pin2", [ride(5, "18:00")], "PIN");
  expect((await receive(other.rides[0]!.id, { method: "POS", amountCents: other.totalCents, terminalRef: "0042" })).body.error?.code).toBe("TERMINAL_REF_USED");
  expect((await listPayments(panel.db, { search: other.ref, state: "open", month: null, page: 1 })).rows).toHaveLength(1);
});

it("EC-23: her biten yolculuk tek ritbewijs üretir; ödeme değişmez", async () => {
  const booking = await confirmed("belge", [ride(6, "14:00"), ride(6, "18:00", { kind: "RETURN", points: [utrecht, brink] })], "CASH");
  const act = async (handler: unknown, id: string) => panel.call(handler, "POST", { as: admin, id, revision: (await panel.db.ride.findUniqueOrThrow({ where: { id } })).revision });
  const [out, back] = booking.rides as [(typeof booking.rides)[0], (typeof booking.rides)[0]];
  expect((await act(startRide.POST, out.id)).body.error?.code).toBe("RIDE_TOO_EARLY");
  expect((await act(complete.POST, out.id)).body.error?.code).toBe("RIDE_STATE");
  await panel.db.ride.updateMany({ where: { bookingId: booking.id }, data: { pickupAt: new Date(Date.now() + 3_600_000) } });
  for (const item of [out, back]) {
    expect((await act(startRide.POST, item.id)).status).toBe(200);
    expect((await act(complete.POST, item.id)).status).toBe(200);
  }
  expect((await act(complete.POST, back.id)).body.error?.code).toBe("RIDE_STATE");
  await work();
  const receipts = mailsTo(booking.email).filter((mail) => mail.subject === `Uw ritbewijs voor rit ${booking.ref}`);
  expect(receipts.map((mail) => mail.attachments![0]!.filename)).toEqual([expect.stringMatching(/^RB-\d+\.pdf$/), expect.stringMatching(/^RB-\d+\.pdf$/)]);
  const { body } = await panel.call<BookingView>(view.POST, "POST", { as: guest(), body: { token: booking.viewToken } });
  expect(body).toMatchObject({ status: "COMPLETED", payment: { state: "inVehicle", openCents: booking.totalCents } });
  expect(body.documents.map((item) => item.type)).toEqual(["RIDE_RECEIPT", "RIDE_RECEIPT"]);

  const number = body.documents[0]!.number;
  expect((await panel.call(resend.POST, "POST", { as: admin, id: body.documents[0]!.id })).status).toBe(200);
  await work();
  expect(mailsTo(booking.email).filter((mail) => mail.subject.startsWith("Uw ritbewijs"))).toHaveLength(3);
  expect((await listDocuments(panel.db, { search: number, type: null, month: null, page: 1 })).total).toBe(1);
});

it("gün sonu bütün araç içi tahsilatı bir kez kapatır; fark açıklama ister", async () => {
  const before = await dayOverview(panel.db, today());
  expect(before.rows.length).toBeGreaterThanOrEqual(2);
  const close = (body: object) => panel.call(closings.POST, "POST", { as: admin, body: { date: today(), countedCents: before.cashCents - 100, expectedCents: before.cashCents, explanation: null, ...body } });
  expect((await close({})).body.error).toMatchObject({ code: "INVALID_INPUT", field: "explanation" });
  expect((await close({ expectedCents: before.cashCents + 1 })).status).toBe(412);
  expect((await close({ date: addDays(today(), 1), explanation: "x" })).status).toBe(422);
  expect((await close({ explanation: "Wisselgeld" })).status).toBe(201);
  expect((await close({ explanation: "Wisselgeld" })).body.error?.code).toBe("DAY_CLOSED");
  const after = await dayOverview(panel.db, today());
  expect(after).toMatchObject({ cashCents: before.cashCents, posCents: before.posCents, closing: { differenceCents: -100, explanation: "Wisselgeld", closedBy: "Beheerder" } });
  // Kapanıştan sonra alınan para sonraki kapanışa geçer.
  const later = await confirmed("sonra", [ride(7, "14:00")], "CASH");
  await receive(later.rides[0]!.id, { method: "CASH", amountCents: later.totalCents });
  expect((await dayOverview(panel.db, addDays(today(), 1))).rows.map((row) => row.ref)).toEqual([later.ref]);
});
