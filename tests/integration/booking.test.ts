import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as bookings from "@/app/api/v1/bookings/route";
import * as link from "@/app/api/v1/bookings/link/route";
import * as view from "@/app/api/v1/bookings/view/route";
import * as withdraw from "@/app/api/v1/bookings/withdraw/route";
import * as quoteRequests from "@/app/api/v1/quote-requests/route";
import * as quotes from "@/app/api/v1/quotes/route";
import { TERMS_VERSION } from "@/domain/contact";
import { addDays, toLocal, today } from "@/domain/local-time";
import type { TripRide } from "@/domain/trip";
import { fixtureLocations } from "@/integrations/locations";
import { fixtureRouter, type Router } from "@/integrations/routing";
import type { BookingView } from "@/server/bookings";
import { visiblePlaces } from "@/server/locations";
import { createQuote, removeStaleQuotes, type QuoteView } from "@/server/trips";
import { runOnce } from "@/worker/runner";
import { newClient, openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let schiphol: string;
beforeAll(async () => {
  panel = await openPanel();
  await panel.db.user.create({ data: { name: "Eigenaar", email: "baas@example.test", role: "OWNER", emailVerified: true } });
  schiphol = (await visiblePlaces(panel.db, "NL")).find((place) => place.label === "Luchthaven Schiphol")!.id;
});
afterAll(() => panel?.test.drop());

const [brink, laan, utrecht] = ["address:baarn-brink", "address:baarn-laanstraat", "address:utrecht-croeselaan"];
const ride = (points: string[], change: Partial<TripRide> = {}): TripRide => ({ kind: "OUT", points, date: addDays(today(), 7), time: "14:00", passengers: 2, ...change });
const quote = (rides: TripRide[], route: Router = fixtureRouter, now?: Date) => createQuote(panel.db, { locations: fixtureLocations, route }, rides, "NL", now);
const person = { name: "Sara de Vries", email: "Sara@Example.test", phone: "06 12 34 56 78", locale: "NL", paymentChoice: "ONLINE", inVehicleMethod: null, termsVersion: TERMS_VERSION, accepted: true };
const book = (quoteId: string, { key, ...change }: Record<string, unknown> & { key?: string } = {}) => panel.call<{ ref: string; status: string; token: string }>(bookings.POST, "POST", { as: newClient(), key, body: { ...person, quoteId, ...change } });
const open = (token: string) => panel.call<BookingView>(view.POST, "POST", { as: newClient(), body: { token } });
const work = () => runOnce({ db: panel.db, mailer: panel.mailer, workerId: "test", checkRecipient: "info@example.test", appUrl: "http://localhost:47300", secret: process.env.BETTER_AUTH_SECRET! });

it("AC-03: duraklı gidiş €15 ve ayrı dönüş €10, toplam €25; her yön kendi koşulunu taşır", async () => {
  const route: Router = async (points) => (points.length === 3 ? { metres: 5000, seconds: 900 } : { metres: 2000, seconds: 480 });
  const result = await quote([ride([brink, laan, "address:eemnes-laarderweg"]), ride(["address:eemnes-laarderweg", brink], { kind: "RETURN", date: addDays(today(), 8), time: "10:00" })], route);
  expect(result.rides.map((item) => [item.kind, item.grossCents, item.limitCents, item.points.length])).toEqual([
    ["OUT", 1500, 225, 3],
    ["RETURN", 1000, 150, 2],
  ]);
  expect(result).toMatchObject({ totalCents: 2500, validSeconds: 900 });
  expect(Date.parse(result.rides[1]!.pickupAt) - Date.parse(result.rides[1]!.freeUntil)).toBe(120 * 60_000);

  const { status, body } = await book(result.quoteId);
  expect([status, body.status]).toEqual([201, "PENDING"]);
  const booking = await panel.db.booking.findUniqueOrThrow({ where: { ref: body.ref }, include: { rides: true } });
  expect(booking.rides).toHaveLength(2);
  // Talep kapasite ayırmaz ve ödeme başlatmaz.
  expect(await panel.db.block.count()).toBe(0);
  expect(await panel.db.paymentAttempt.count()).toBe(0);
});

it("AC-04: Schiphol'de 00.20 varış önceki gün 23.20 alış verir", async () => {
  const date = addDays(today(), 7);
  const { rides } = await quote([ride([brink, schiphol], { date, time: "00:20", arrival: true })]);
  expect(toLocal(rides[0]!.pickupAt)).toEqual({ date: addDays(date, -1), time: "23:20" });
  expect(toLocal(rides[0]!.targetArrivalAt!)).toEqual({ date, time: "00:20" });
  expect(rides[0]).toMatchObject({ marginMinutes: 15, seconds: 2700, grossCents: 13_500, limitCents: 2000 });
});

it("EC-03, EC-04: yetişilemeyen dönüş ve geç kalan varış yalnız o yolculukta, öneriyle işaretlenir", async () => {
  const date = addDays(today(), 7);
  const busy = await quote([ride([brink, utrecht]), ride([utrecht, brink], { kind: "RETURN", time: "14:30" })]).catch((error: { details: { issues: { earliest: string }[] } }) => error);
  expect(busy).toMatchObject({ status: 422, details: { issues: [{ ride: 1, field: "time", problem: "RETURN_BUSY" }] } });
  expect(toLocal((busy as { details: { issues: { earliest: string }[] } }).details.issues[0]!.earliest)).toEqual({ date, time: "14:45" });
  // 11.00'de sorulan 13.30 varış, 2 saat ön bildirim ve 1 saat yol ile ancak 14.00 olur.
  const late = await quote([ride([brink, schiphol], { date: "2027-01-14", time: "13:30", arrival: true })], fixtureRouter, new Date("2027-01-14T10:00:00Z")).catch((error: unknown) => error);
  expect(late).toMatchObject({ details: { issues: [{ ride: 0, problem: "TOO_LATE", earliest: "2027-01-14T13:00:00.000Z" }] } });
});

it("AC-05, EC-28: aynı teklif tek talep, tek alındı iletisi ve tek yönetici görevi üretir", async () => {
  const { quoteId } = await quote([ride([brink, utrecht])]);
  const before = panel.mailer.sent.length;
  const key = `quote-${quoteId}`;
  const answers = await Promise.all([book(quoteId, { key }), book(quoteId, { key })]);
  expect(answers.map((answer) => answer.status)).toEqual([201, 201]);
  expect(answers[0]!.body).toEqual(answers[1]!.body);
  // İkinci sekme: aynı teklif, başka istek.
  const others = await Promise.all([book(quoteId), book(quoteId)]);
  expect(others.map((answer) => [answer.status, answer.body.error?.code])).toEqual(Array(2).fill([409, "QUOTE_USED"]));

  const booking = await panel.db.booking.findUniqueOrThrow({ where: { initialQuoteId: quoteId }, include: { notifications: true } });
  expect(booking).toMatchObject({ status: "PENDING", contactEmail: "sara@example.test", contactPhone: "+31612345678", termsVersion: TERMS_VERSION, acceptedQuoteId: null });
  expect(booking.notifications).toHaveLength(1);
  await work();
  await work();
  const mails = panel.mailer.sent.slice(before).filter((mail) => mail.subject.includes(booking.ref));
  expect(mails.map((mail) => mail.to).sort()).toEqual(["info@example.test", "sara@example.test"]);
  const received = mails.find((mail) => mail.to === "sara@example.test")!;
  expect(received.subject).toBe(`We hebben uw ritaanvraag ${booking.ref} ontvangen`);
  expect(received.text).toMatch(/€\s60,00/);
  expect(received.text).toMatch(/maximaal 15% van de ritprijs en nooit meer dan €\s9,00/);
  // Ham anahtar yalnız iletide bulunur.
  const token = /#(\S+)/.exec(received.text)![1]!;
  expect(token).toBe(answers[0]!.body.token);
  expect(JSON.stringify([await panel.db.outboxEvent.findMany(), await panel.db.actionToken.findMany()])).not.toContain(token);
  expect(mails.find((mail) => mail.to === "info@example.test")!.subject).not.toMatch(/Brink|Sara/);
});

it("EC-05: tutar gönderen, süresi dolan, kabulsüz veya eksik ödeme seçimli istek reddedilir", async () => {
  const { quoteId } = await quote([ride([brink, utrecht])]);
  expect(await book(quoteId, { totalCents: 100 })).toMatchObject({ status: 400 });
  expect(await book(quoteId, { accepted: false })).toMatchObject({ status: 400 });
  expect(await book(quoteId, { paymentChoice: "IN_VEHICLE" })).toMatchObject({ status: 400, body: { error: { field: "inVehicleMethod" } } });
  expect(await book(quoteId, { termsVersion: "eski" })).toMatchObject({ status: 409, body: { error: { code: "TERMS_CHANGED" } } });
  // Reddedilen denemeler teklifi tüketmez.
  expect((await panel.db.quote.findUniqueOrThrow({ where: { id: quoteId } })).consumedAt).toBeNull();
  const old = await quote([ride([brink, utrecht])], fixtureRouter, new Date(Date.now() - 16 * 60_000));
  expect(await book(old.quoteId)).toMatchObject({ status: 410, body: { error: { code: "QUOTE_EXPIRED" } } });
  expect(await book(randomUUID())).toMatchObject({ status: 410 });
});

it("AC-11: kabul edilen tutar sonraki tarifeden etkilenmez; aynı kişi tek müşteri kaydıdır", async () => {
  const first = await quote([ride([brink, utrecht])]);
  const second = await quote([ride([brink, utrecht], { time: "18:00" })]);
  const [a, b] = [await book(first.quoteId, { name: "Ali", email: "ali@example.test" }), await book(second.quoteId, { name: "ali", email: "ALI@example.test", paymentChoice: "IN_VEHICLE", inVehicleMethod: "PIN" })];
  expect(await panel.db.customer.count({ where: { email: "ali@example.test" } })).toBe(1);
  expect(Number(b.body.ref.slice(3))).toBe(Number(a.body.ref.slice(3)) + 1);
  expect((await open(b.body.token)).body).toMatchObject({ ref: b.body.ref, totalCents: 6000, paymentChoice: "IN_VEHICLE", inVehicleMethod: "PIN" });
  // EC-18: hesabı olan müşteriye kendiliğinden bağlanmaz.
  const user = await panel.db.user.create({ data: { name: "Ali", email: "ali@example.test", role: "CUSTOMER" } });
  await panel.db.customer.updateMany({ where: { email: "ali@example.test" }, data: { userId: user.id } });
  await book((await quote([ride([brink, utrecht])])).quoteId, { name: "Ali", email: "ali@example.test" });
  expect(await panel.db.customer.count({ where: { email: "ali@example.test" } })).toBe(2);
});

it("EC-29: bağlantıyı açmak bir şey değiştirmez; geri çekme bir kez işler ve ücretsizdir", async () => {
  const { body } = await book((await quote([ride([brink, utrecht])])).quoteId, { email: "intrek@example.test" });
  for (let i = 0; i < 3; i++) expect(await open(body.token)).toMatchObject({ status: 200, body: { status: "PENDING" } });
  expect(JSON.stringify((await open(body.token)).body)).not.toMatch(/\+31612345678|internalNote/);
  const pull = () => panel.call<BookingView>(withdraw.POST, "POST", { as: newClient(), body: { token: body.token } });
  const answers = await Promise.all([pull(), pull()]);
  expect(answers.map((answer) => [answer.status, answer.body.status])).toEqual(Array(2).fill([200, "WITHDRAWN"]));
  await work();
  expect(panel.mailer.sent.filter((mail) => mail.subject === `Aanvraag ${body.ref} is ingetrokken`).map((mail) => mail.to).sort()).toEqual(["info@example.test", "intrek@example.test"]);

  // Karar verilmiş talep geri çekilemez.
  const decided = await book((await quote([ride([brink, utrecht])])).quoteId);
  await panel.db.booking.update({ where: { ref: decided.body.ref }, data: { status: "REJECTED" } });
  expect(await panel.call(withdraw.POST, "POST", { as: newClient(), body: { token: decided.body.token } })).toMatchObject({ status: 409, body: { error: { code: "ALREADY_DECIDED" } } });
});

it("bilinmeyen ve süresi biten bağlantı bilgi vermez; yeni bağlantı yalnız kayıtlı adrese gider", async () => {
  const { body } = await book((await quote([ride([brink, utrecht])])).quoteId, { email: "link@example.test" });
  expect(await open("x".repeat(43))).toMatchObject({ status: 404, body: { error: { code: "LINK_UNKNOWN" } } });
  await panel.db.actionToken.updateMany({ where: { booking: { ref: body.ref } }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await open(body.token);
  expect([expired.status, Object.keys(expired.body)]).toEqual([410, ["error"]]);

  const ask = (reference: string, email: string) => panel.call(link.POST, "POST", { as: newClient(), body: { reference, email } });
  const [right, wrong] = [await ask(body.ref.toLowerCase(), "link@example.test"), await ask(body.ref, "vreemd@example.test")];
  expect([right.status, right.body]).toEqual([wrong.status, wrong.body]);
  await work();
  const mails = panel.mailer.sent.filter((mail) => mail.subject === `Uw nieuwe link voor aanvraag ${body.ref}`);
  expect(mails.map((mail) => mail.to)).toEqual(["link@example.test"]);
  expect((await open(/#(\S+)/.exec(mails[0]!.text)![1]!)).body.ref).toBe(body.ref);
});

it("EC-02: teklif isteği yolculuk açmaz, yazılan adresi saklar ve işletmeye gider", async () => {
  const bookingsBefore = await panel.db.booking.count();
  const body = { name: "Sara", email: "offerte@example.test", phone: "+31612345678", locale: "TR", message: "Arka kapı", rides: [{ points: [{ id: brink, text: "Brink, Baarn" }, { id: null, text: "Dorpsweg 3" }], date: addDays(today(), 7), time: "14:00", passengers: 2 }] };
  const key = randomUUID();
  const answers = [await panel.call<{ ref: string }>(quoteRequests.POST, "POST", { as: newClient(), key, body }), await panel.call<{ ref: string }>(quoteRequests.POST, "POST", { as: newClient(), key, body })];
  expect(answers.map((answer) => answer.body.ref)).toEqual(["OF-1001", "OF-1001"]);
  expect(await panel.db.quoteRequest.findMany({ include: { rides: { include: { stops: { orderBy: { seq: "asc" } } } } } })).toMatchObject([{ status: "NEW", reasonCode: "ADDRESS_UNKNOWN", rides: [{ stops: [{ source: "ADDRESS", sourceRef: "baarn-brink" }, { source: "TEXT", sourceRef: null, address: "Dorpsweg 3" }] }] }]);
  expect(await panel.db.booking.count()).toBe(bookingsBefore);
  await work();
  expect(panel.mailer.sent.find((mail) => mail.subject.includes("OF-1001"))).toMatchObject({ to: "info@example.test", replyTo: "offerte@example.test" });
});

it("kullanılmayan teklif bir gün sonra silinir, başvurulan kalır", async () => {
  const stale = await quote([ride([brink, utrecht])], fixtureRouter, new Date(Date.now() - 25 * 3_600_000));
  const { body } = await panel.call<QuoteView>(quotes.POST, "POST", { as: newClient(), body: { locale: "NL", rides: [ride([brink, utrecht])] } });
  await book(body.quoteId);
  expect(await removeStaleQuotes(panel.db)).toBe(1);
  expect(await panel.db.quote.findMany({ where: { id: { in: [stale.quoteId, body.quoteId] } }, select: { id: true } })).toEqual([{ id: body.quoteId }]);
});
