import { afterAll, beforeAll, expect, it } from "vitest";
import * as approve from "@/app/api/v1/admin/bookings/[id]/approve/route";
import * as privacyDone from "@/app/api/v1/admin/privacy-requests/[id]/route";
import * as adminDocument from "@/app/api/v1/admin/documents/[id]/route";
import * as confirmEmail from "@/app/api/v1/auth/email/route";
import * as link from "@/app/api/v1/auth/link/route";
import * as register from "@/app/api/v1/auth/register/route";
import * as registerVerify from "@/app/api/v1/auth/register/verify/route";
import * as signOut from "@/app/api/v1/auth/sign-out/route";
import * as verify from "@/app/api/v1/auth/verify/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as view from "@/app/api/v1/bookings/view/route";
import * as account from "@/app/api/v1/me/account/route";
import * as claim from "@/app/api/v1/me/bookings/route";
import * as calendar from "@/app/api/v1/me/calendar/route";
import * as documents from "@/app/api/v1/me/documents/[id]/route";
import * as notifications from "@/app/api/v1/me/notifications/route";
import * as preferences from "@/app/api/v1/me/preferences/route";
import * as privacy from "@/app/api/v1/me/privacy/route";
import * as profile from "@/app/api/v1/me/profile/route";
import * as push from "@/app/api/v1/me/push-subscriptions/route";
import * as start from "@/app/api/v1/payments/start/route";
import * as webhook from "@/app/api/v1/webhooks/mollie/route";
import * as payLink from "@/app/mijn/ritten/[id]/betalen/route";
import { TERMS_VERSION } from "@/domain/contact";
import { addDays, today } from "@/domain/local-time";
import type { TripRide } from "@/domain/trip";
import { fakeCheckout } from "@/integrations/checkout";
import { fixtureLocations } from "@/integrations/locations";
import { fixtureRouter } from "@/integrations/routing";
import { countGuestBookings, listInbox, listMemberDocuments, listMemberRides, memberBooking, type MemberRide } from "@/server/member";
import { createQuote } from "@/server/trips";
import { runOnce } from "@/worker/runner";
import { newClient, openPanel, type Client, type Panel } from "./panel.ts";

const OFFICE = "info@example.test";
const secret = () => process.env.BETTER_AUTH_SECRET!;
let panel: Panel;
let owner: Client;
let admin: Client;
let crew: { vehicleId: string; driverId: string };
beforeAll(async () => {
  panel = await openPanel();
  owner = (await panel.staff("OWNER", "Eigenaar")).client;
  admin = (await panel.staff("ADMIN", "Beheerder")).client;
  crew = { vehicleId: (await panel.db.vehicle.findFirstOrThrow()).resourceId, driverId: (await panel.db.driver.findFirstOrThrow()).resourceId };
});
afterAll(() => panel?.test.drop());

const work = () => runOnce({ db: panel.db, mailer: panel.mailer, workerId: "test", checkRecipient: OFFICE, appUrl: "http://localhost:47300", secret: secret() });
const mailsTo = (email: string) => panel.mailer.sent.filter((mail) => mail.to === email);
const tokenIn = (email: string) => /#(\S+)/.exec(mailsTo(email).at(-1)!.text)![1]!;

async function member(name: string) {
  const email = `${name.toLowerCase()}@example.test`;
  const client = newClient();
  expect((await panel.call(register.POST, "POST", { as: client, body: { name, email, locale: "NL" } })).status).toBe(202);
  await work();
  const result = await panel.call<{ next: string }>(registerVerify.POST, "POST", { as: client, body: { token: tokenIn(email) } });
  expect([result.status, result.body.next]).toEqual([201, "account"]);
  const { id } = await panel.db.user.findUniqueOrThrow({ where: { email } });
  return { id, email, client, name };
}
type Person = Awaited<ReturnType<typeof member>>;

async function book(offset: number, time: string, email: string, as: Client = newClient()) {
  const ride: TripRide = { kind: "OUT", points: ["address:baarn-brink", "address:utrecht-croeselaan"], date: addDays(today(), 10 + offset), time, passengers: 1 };
  const quote = await createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, [ride], "NL");
  const { status, body } = await panel.call<{ ref: string; token: string }>(bookings.POST, "POST", { as, body: { name: "Sara de Vries", phone: "06 12 34 56 78", email, locale: "NL", paymentChoice: "ONLINE", inVehicleMethod: null, termsVersion: TERMS_VERSION, accepted: true, quoteId: quote.quoteId } });
  expect(status).toBe(201);
  const { id, revision } = await panel.db.booking.findUniqueOrThrow({ where: { ref: body.ref } });
  return { id, revision, ...body };
}
async function confirmAndPay(booking: Awaited<ReturnType<typeof book>>, email: string) {
  expect((await panel.call(approve.POST, "POST", { as: admin, id: booking.id, revision: booking.revision, body: { assignments: [crew] } })).status).toBe(200);
  await work();
  const token = /betalen#(\S+)/.exec(mailsTo(email).at(-1)!.text)![1];
  const { body } = await panel.call<{ url: string }>(start.POST, "POST", { as: newClient(), body: { token } });
  const id = body.url.split("/").at(-1)!;
  await fakeCheckout()!.settle(id, { status: "PAID" });
  await webhook.POST(new Request("http://localhost:47300/api/v1/webhooks/mollie", { method: "POST", body: new URLSearchParams({ id }) }));
  await work();
}
const ridesOf = async (person: Person) => (await panel.call<{ rides: MemberRide[] }>(calendar.GET, "GET", { as: person.client })).body.rides;

it("hesap yalnız doğrulanan adresle açılır; bağlantı bir kez çalışır ve kayıtlı adres yanıttan anlaşılmaz", async () => {
  const client = newClient();
  const body = { name: "Fatma Demir", email: "Fatma@Example.test", locale: "TR" };
  expect((await panel.call(register.POST, "POST", { as: client, body })).status).toBe(202);
  expect(await panel.db.user.count({ where: { email: "fatma@example.test" } })).toBe(0);
  await work();
  const token = tokenIn("fatma@example.test");
  expect(mailsTo("fatma@example.test").at(-1)!.text).toContain("/account/bevestigen#");
  const [first, second] = await Promise.all([1, 2].map(() => panel.call(registerVerify.POST, "POST", { as: newClient(), body: { token } })));
  expect([first!.status, second!.status].sort()).toEqual([201, 410]);
  expect(await panel.db.user.findUniqueOrThrow({ where: { email: "fatma@example.test" }, include: { customer: true } })).toMatchObject({ role: "CUSTOMER", locale: "TR", emailVerified: true, customer: { name: "Fatma Demir", phone: "" } });
  // Aynı adresle yeni kayıt yeni hesap açmaz; giriş bağlantısı gider.
  expect((await panel.call(register.POST, "POST", { as: client, body })).status).toBe(202);
  await work();
  expect(mailsTo("fatma@example.test").at(-1)!.text).toContain("/inloggen/bevestigen#");
  const signedIn = await panel.call<{ next: string }>(verify.POST, "POST", { as: client, body: { token: tokenIn("fatma@example.test") } });
  expect([signedIn.status, signedIn.body.next]).toEqual([200, "account"]);
  // Bilinmeyen adres de aynı yanıtı alır, ileti gitmez.
  expect((await panel.call(link.POST, "POST", { as: newClient(), body: { email: "onbekend@example.test" } })).status).toBe(202);
  await work();
  expect(mailsTo("onbekend@example.test")).toEqual([]);
  expect((await panel.call(register.POST, "POST", { as: client, body: { name: " ", email: "x", locale: "NL" } })).body.error?.code).toBe("INVALID_INPUT");
});

it("US/AC-18, 19: aynı gün iki müşteri yalnız kendi yolculuğunu ve belgesini açar", async () => {
  const [anna, bram] = [await member("Anna"), await member("Bram")];
  const ofAnna = await book(0, "09:00", anna.email, anna.client);
  const ofBram = await book(0, "15:00", bram.email, bram.client);
  await confirmAndPay(ofAnna, anna.email);
  await confirmAndPay(ofBram, bram.email);
  const [rideA, rideB] = [await ridesOf(anna), await ridesOf(bram)];
  expect([rideA.map((ride) => ride.ref), rideB.map((ride) => ride.ref)]).toEqual([[ofAnna.ref], [ofBram.ref]]);
  expect(rideA[0]).toMatchObject({ status: "confirmed", group: "upcoming", payment: "paid", payable: false });
  expect(rideA[0]!.pickupAt.slice(0, 10)).toBe(rideB[0]!.pickupAt.slice(0, 10));
  expect(JSON.stringify(rideA)).not.toContain(ofBram.ref);

  const [invoice] = await listMemberDocuments(panel.db, anna.id);
  expect(invoice).toMatchObject({ type: "INVOICE", ref: ofAnna.ref });
  const context = (id: string) => ({ params: Promise.resolve({ id }) });
  const own = await documents.GET(new Request("http://localhost:47300/api/v1/test", { headers: { cookie: [...anna.client.cookies].map((pair) => pair.join("=")).join("; ") } }), context(invoice!.id));
  expect([own.status, own.headers.get("content-type"), own.headers.get("cache-control")]).toEqual([200, "application/pdf", expect.stringContaining("no-store")]);
  expect(Buffer.from(await own.arrayBuffer()).subarray(0, 4).toString()).toBe("%PDF");
  // Kimlik bilinse de başkasının kaydı yokmuş gibi yanıtlanır.
  expect((await panel.call(documents.GET, "GET", { as: bram.client, id: invoice!.id })).status).toBe(404);
  expect((await panel.call(documents.POST, "POST", { as: bram.client, id: invoice!.id })).status).toBe(404);
  await expect(memberBooking(panel.db, secret(), bram.id, ofAnna.id)).rejects.toMatchObject({ status: 404 });
  expect((await memberBooking(panel.db, secret(), anna.id, ofAnna.id)).booking.ref).toBe(ofAnna.ref);
  // Oturumsuz istek ve yönetici oturumu müşteri uçlarını açmaz; müşteri de yönetim uçlarını açamaz.
  expect((await panel.call(documents.GET, "GET", { as: newClient(), id: invoice!.id })).status).toBe(401);
  expect((await panel.call(calendar.GET, "GET", { as: admin })).status).toBe(401);
  expect((await panel.call(adminDocument.GET, "GET", { as: bram.client, id: invoice!.id })).status).toBe(401);
  const pay = async (client: Client) => {
    const response = await payLink.GET(new Request("http://localhost:47300/", { headers: { cookie: [...client.cookies].map((pair) => pair.join("=")).join("; ") } }), { params: Promise.resolve({ id: ofAnna.id }) });
    return response.headers.get("location");
  };
  expect([await pay(anna.client), await pay(bram.client), await pay(newClient())]).toEqual([expect.stringMatching(/^\/betalen#/), "/mijn/ritten", "/inloggen/uitgelogd"]);

  // Belge yeniden istenince yalnız rezervasyonun adresine gider.
  const before = mailsTo(anna.email).length;
  expect((await panel.call(documents.POST, "POST", { as: anna.client, id: invoice!.id })).status).toBe(200);
  await work();
  expect(mailsTo(anna.email)).toHaveLength(before + 1);
  expect(mailsTo(anna.email).at(-1)!.attachments).toHaveLength(1);

  // Girişli müşterinin başvurusu hesabına yazılır ve boş telefonu tamamlar.
  expect(await panel.db.customer.findUniqueOrThrow({ where: { userId: anna.id } })).toMatchObject({ phone: expect.stringContaining("612345678") });
  // Gönderilen iletiler bildirim listesindedir; yeniden istenen belge ikinci bildirim üretmez.
  const inbox = await listInbox(panel.db, anna.id);
  expect(inbox.map((item) => item.kind).sort()).toEqual(["booking.confirmed", "booking.received", "payment.received"]);
  expect((await panel.call<{ read: number }>(notifications.POST, "POST", { as: bram.client })).body.read).toBe(3);
  expect((await listInbox(panel.db, anna.id)).every((item) => !item.read)).toBe(true);
});

it("EC-18: misafir rezervasyonu hesaba kendiliğinden bağlanmaz; yalnız doğrulanmış aynı adres kendisi ekler", async () => {
  const email = "cem@example.test";
  const mine = await book(1, "09:00", email);
  const other = await book(1, "15:00", "ander@example.test");
  const cem = await member("Cem");
  expect(await ridesOf(cem)).toEqual([]);
  expect(await countGuestBookings(panel.db, cem)).toBe(1);
  const stranger = await member("Dirk");
  await panel.call(claim.POST, "POST", { as: stranger.client });
  expect(await ridesOf(stranger)).toEqual([]);
  expect((await panel.call(claim.POST, "POST", { as: cem.client })).status).toBe(200);
  expect((await ridesOf(cem)).map((ride) => ride.ref)).toEqual([mine.ref]);
  expect(await countGuestBookings(panel.db, cem)).toBe(0);
  expect(await listMemberRides(panel.db, stranger.id)).toEqual([]);
  // Misafir bağlantısı çalışmaya devam eder.
  for (const booking of [mine, other]) expect((await panel.call(view.POST, "POST", { as: newClient(), body: { token: booking.token } })).status).toBe(200);
});

it("profil: ad ve telefon hemen, e-posta yeni adresteki bağlantıyla değişir; kabul edilmiş rezervasyon değişmez", async () => {
  const [eva, taken] = [await member("Eva"), await member("Frits")];
  const booking = await book(2, "09:00", eva.email, eva.client);
  const save = (email: string) => panel.call(profile.PUT, "PUT", { as: eva.client, body: { name: "Eva Bakker", email, phone: "+31 6 98 76 54 32" } });
  expect((await save("nieuw@example.test")).status).toBe(200);
  expect(await panel.db.user.findUniqueOrThrow({ where: { id: eva.id } })).toMatchObject({ name: "Eva Bakker", email: eva.email });
  await work();
  const token = tokenIn("nieuw@example.test");
  expect((await panel.call(confirmEmail.POST, "POST", { as: newClient(), body: { token } })).status).toBe(200);
  expect((await panel.call(confirmEmail.POST, "POST", { as: newClient(), body: { token } })).status).toBe(410);
  expect(await panel.db.user.findUniqueOrThrow({ where: { id: eva.id } })).toMatchObject({ email: "nieuw@example.test" });
  await work();
  expect(mailsTo(eva.email).at(-1)!.subject).toBe("Uw e-mailadres bij EasyGo Vervoer is gewijzigd");
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ contactEmail: eva.email, contactName: "Sara de Vries" });
  // Kullanılan adres için ileti gitmez, yanıt aynıdır.
  const before = mailsTo(taken.email).length;
  expect((await save(taken.email)).status).toBe(200);
  await work();
  expect(mailsTo(taken.email)).toHaveLength(before);
  expect((await panel.call(profile.PUT, "PUT", { as: eva.client, body: { name: "", email: "x", phone: "1" } })).body.error).toMatchObject({ code: "INVALID_INPUT" });
});

it("EC-19: tercihler kaydedilir; kapalı push reddedilir ve e-posta sürer", async () => {
  const gul = await member("Gul");
  for (const body of [{ locale: "TR" }, { theme: "DARK" }, { reminderEmails: false }]) expect((await panel.call(preferences.PUT, "PUT", { as: gul.client, body })).status).toBe(200);
  expect(await panel.db.user.findUniqueOrThrow({ where: { id: gul.id }, include: { customer: true } })).toMatchObject({ locale: "TR", theme: "DARK", reminderEmails: false, customer: { locale: "TR" } });
  for (const body of [{}, { locale: "DE" }]) expect((await panel.call(preferences.PUT, "PUT", { as: gul.client, body })).status).toBe(400);
  const refused = await panel.call(push.POST, "POST", { as: gul.client, body: { endpoint: "https://push.example.test/1", keys: { p256dh: "a", auth: "b" } } });
  expect([refused.status, refused.body.error?.code, await panel.db.pushSubscription.count()]).toEqual([409, "PUSH_OFF", 0]);
  const signedOut = await panel.call<{ next: string }>(signOut.POST, "POST", { as: gul.client });
  expect(signedOut.body.next).toBe("member-login");
  expect((await panel.call(calendar.GET, "GET", { as: gul.client })).status).toBe(401);
});

it("gizlilik: veri isteği bir kez açılır, hesap silinince oturum kapanır, rezervasyon ve fatura kalır", async () => {
  const hans = await member("Hans");
  const booking = await book(3, "09:00", hans.email, hans.client);
  await confirmAndPay(booking, hans.email);
  const [one, two] = [await panel.call<{ id: string }>(privacy.POST, "POST", { as: hans.client }), await panel.call<{ id: string }>(privacy.POST, "POST", { as: hans.client })];
  expect([one.status, two.body.id]).toEqual([201, one.body.id]);
  await work();
  expect(mailsTo(OFFICE).filter((mail) => mail.subject.startsWith("Nieuw privacyverzoek"))).toHaveLength(1);
  const finish = (as: Client, note = "Overzicht gestuurd") => panel.call(privacyDone.POST, "POST", { as, id: one.body.id, body: { note } });
  expect([(await finish(admin)).status, (await finish(owner, " ")).status, (await finish(owner)).status, (await finish(owner)).status]).toEqual([403, 400, 200, 409]);

  const copy: Client = { ip: hans.client.ip, cookies: new Map(hans.client.cookies) };
  expect((await panel.call(account.DELETE, "DELETE", { as: hans.client })).status).toBe(200);
  expect((await panel.call(calendar.GET, "GET", { as: copy })).status).toBe(401);
  expect(await panel.db.user.findUniqueOrThrow({ where: { id: hans.id } })).toMatchObject({ name: "–", status: "DISABLED" });
  expect(await panel.db.user.count({ where: { email: hans.email } })).toBe(0);
  expect(await panel.db.auditLog.count({ where: { actorId: hans.id, actorLabel: { not: "–" } } })).toBe(0);
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { documents: true } })).toMatchObject({ status: "CONFIRMED", documents: [{ type: "INVOICE" }] });
  expect((await panel.call(view.POST, "POST", { as: newClient(), body: { token: booking.token } })).status).toBe(200);
  expect(await panel.db.privacyRequest.count({ where: { kind: "ERASURE", status: "VERIFIED", email: hans.email } })).toBe(1);
  await expect(panel.db.auditLog.updateMany({ where: { actorId: hans.id }, data: { actorLabel: "x" } })).rejects.toThrow();
});
