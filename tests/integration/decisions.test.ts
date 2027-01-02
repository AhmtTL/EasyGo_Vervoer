import { afterAll, beforeAll, expect, it } from "vitest";
import * as approve from "@/app/api/v1/admin/bookings/[id]/approve/route";
import * as proposal from "@/app/api/v1/admin/bookings/[id]/proposal/route";
import * as options from "@/app/api/v1/admin/bookings/[id]/proposal/options/route";
import * as reject from "@/app/api/v1/admin/bookings/[id]/reject/route";
import * as manual from "@/app/api/v1/admin/bookings/route";
import * as staffQuotes from "@/app/api/v1/admin/quotes/route";
import * as exceptions from "@/app/api/v1/admin/availability/exceptions/route";
import * as settings from "@/app/api/v1/admin/availability/settings/route";
import * as week from "@/app/api/v1/admin/availability/week/route";
import * as blocks from "@/app/api/v1/admin/blocks/route";
import * as availability from "@/app/api/v1/availability/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as view from "@/app/api/v1/bookings/view/route";
import * as respond from "@/app/api/v1/proposals/respond/route";
import { TERMS_VERSION } from "@/domain/contact";
import { addDays, toLocal, today } from "@/domain/local-time";
import type { TripRide } from "@/domain/trip";
import { fixtureLocations } from "@/integrations/locations";
import { fixtureRouter } from "@/integrations/routing";
import { customerSettings } from "@/server/availability";
import type { BookingView } from "@/server/bookings";
import type { ProposalOptions } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { calendar, getRequest, openRequests } from "@/server/requests";
import { createQuote, type QuoteView } from "@/server/trips";
import { runOnce } from "@/worker/runner";
import { newClient, openPanel, type Client, type Panel } from "./panel.ts";

let panel: Panel;
let owner: Client;
let admin: Client;
let crew: { vehicleId: string; driverId: string };
beforeAll(async () => {
  panel = await openPanel();
  owner = (await panel.staff("OWNER", "Eigenaar")).client;
  admin = (await panel.staff("ADMIN", "Beheerder")).client;
  const [vehicle, driver] = [await panel.db.vehicle.findFirstOrThrow(), await panel.db.driver.findFirstOrThrow()];
  crew = { vehicleId: vehicle.resourceId, driverId: driver.resourceId };
});
afterAll(() => panel?.test.drop());

const [brink, utrecht] = ["address:baarn-brink", "address:utrecht-croeselaan"];
/** Her test kendi gününü kullanır. */
const day = (offset: number) => addDays(today(), 10 + offset);
const ride = (date: string, time: string, change: Partial<TripRide> = {}): TripRide => ({ kind: "OUT", points: [brink, utrecht], date, time, passengers: 2, ...change });
const person = { name: "Sara de Vries", phone: "06 12 34 56 78", locale: "NL", paymentChoice: "ONLINE", inVehicleMethod: null, termsVersion: TERMS_VERSION, accepted: true };
async function request(email: string, ...rides: TripRide[]) {
  const quote = await createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, rides, "NL");
  const { body } = await panel.call<{ ref: string; token: string }>(bookings.POST, "POST", { as: newClient(), body: { ...person, email, quoteId: quote.quoteId } });
  const { id } = await panel.db.booking.findUniqueOrThrow({ where: { ref: body.ref } });
  return { id, rides: rides.length, ...body };
}
const revisionOf = async (id: string) => (await panel.db.booking.findUniqueOrThrow({ where: { id } })).revision;
const confirm = async (as: Client, { id, rides }: { id: string; rides: number }) => panel.call(approve.POST, "POST", { as, id, revision: await revisionOf(id), body: { assignments: Array(rides).fill(crew) } });
const offer = async (id: string, date: string, time: string, change: object = {}, as = admin) => panel.call(proposal.POST, "POST", { as, id, revision: await revisionOf(id), body: { rides: [{ date, time, ...crew }], prices: [null], message: null, ...change } });
const open = (token: string) => panel.call<BookingView>(view.POST, "POST", { as: newClient(), body: { token } });
const answer = (token: string, proposalId: string, decision: string) => panel.call<BookingView>(respond.POST, "POST", { as: newClient(), body: { token, proposalId, decision } });
const activeBlocks = (bookingId: string) => panel.db.block.findMany({ where: { active: true, ride: { bookingId } } });
const work = () => runOnce({ db: panel.db, mailer: panel.mailer, workerId: "test", checkRecipient: "info@example.test", appUrl: "http://localhost:47300", secret: process.env.BETTER_AUTH_SECRET! });
const mails = (to: string) => panel.mailer.sent.filter((mail) => mail.to === to).map((mail) => mail.subject);

it("AC-06, EC-06: iki yönetici son aracı aynı anda onaylayamaz; kaybeden çakışan işi görür", async () => {
  const [a, b] = [await request("a1@example.test", ride(day(0), "14:00")), await request("b1@example.test", ride(day(0), "14:15"))];
  const results = await Promise.all([confirm(owner, a), confirm(admin, b)]);
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  const winner = results[0]!.status === 200 ? a : b;
  const loser = winner === a ? b : a;
  expect(results.find((result) => result.status === 409)!.body.error).toMatchObject({ code: "PLAN_CONFLICT", conflicts: expect.arrayContaining([expect.objectContaining({ kind: "RIDE", ref: winner.ref, ride: 0 })]) });
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: loser.id } })).toMatchObject({ status: "PENDING", decidedById: null });
  expect(await activeBlocks(loser.id)).toHaveLength(0);
  expect(await activeBlocks(winner.id)).toHaveLength(2);
  expect((await openRequests(panel.db, currentDrive())).find((row) => row.id === loser.id)?.state).toBe("conflict");
  await work();
  expect(mails(winner === a ? "a1@example.test" : "b1@example.test")).toContain(`Uw rit ${winner.ref} is bevestigd · betaal online`);
  const entries = (await calendar(panel.db, currentDrive(), day(0), addDays(day(0), 1))).entries;
  expect(entries.map((entry) => [entry.ref, entry.kind]).sort()).toEqual([[winner.ref, "confirmed"], [loser.ref, "conflict"]].sort());
});

it("AC-06: yolculuklardan biri sığmazsa hiçbiri onaylanmaz; sığınca hepsi tek işlemde onaylanır", async () => {
  await confirm(owner, await request("dolu2@example.test", ride(day(1), "18:00")));
  const many = await request("iki@example.test", ride(day(1), "10:00"), ride(day(1), "18:15", { kind: "RETURN", points: [utrecht!, brink!] }));
  expect(await confirm(admin, many)).toMatchObject({ status: 409, body: { error: { conflicts: expect.arrayContaining([expect.objectContaining({ ride: 1 })]) } } });
  expect(await activeBlocks(many.id)).toHaveLength(0);
  expect(await panel.db.ride.count({ where: { bookingId: many.id, status: "PENDING" } })).toBe(2);
  const fits = await request("iki2@example.test", ride(day(1), "10:00"), ride(day(1), "12:00", { kind: "RETURN", points: [utrecht!, brink!] }));
  expect(await confirm(admin, fits)).toMatchObject({ status: 200 });
  expect(await activeBlocks(fits.id)).toHaveLength(4);
});

it("EC-07: aynı talebin yalnız ilk kararı işler", async () => {
  const booking = await request("karar@example.test", ride(day(2), "14:00"));
  const revision = await revisionOf(booking.id);
  const results = await Promise.all([confirm(owner, booking), panel.call(reject.POST, "POST", { as: admin, id: booking.id, revision, body: { reason: "NO_TAXI", note: null } })]);
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  expect(results.find((result) => result.status === 409)!.body.error!.code).toBe("ALREADY_DECIDED");
});

it("AC-07, EC-29: öneri zamanı tutar, bağlantıyı açmak karar vermez, kabul tek onay iletisi üretir", async () => {
  const booking = await request("oneri@example.test", ride(day(3), "14:15"));
  const preview = await panel.call<ProposalOptions>(options.POST, "POST", { as: admin, id: booking.id, body: { rides: [{ date: day(3), time: "17:15" }], prices: [null] } });
  expect(preview.body.offer).toMatchObject({ replyMinutes: 30, conflicts: [], totalCents: 6000 });
  expect(preview.body.starts[0]!.map((at) => toLocal(at).time)).toContain("17:15");
  expect(await offer(booking.id, day(3), "17:15")).toMatchObject({ status: 201 });
  expect((await activeBlocks(booking.id)).map((block) => block.type)).toEqual(["HOLD", "HOLD"]);
  // Tutulan saat başka talebe verilmez.
  expect(await confirm(owner, await request("baska@example.test", ride(day(3), "17:00")))).toMatchObject({ status: 409 });
  await work();
  const mail = panel.mailer.sent.findLast((item) => item.to === "oneri@example.test")!;
  expect(mail.subject).toBe(`Past een andere ophaaltijd voor rit ${booking.ref}?`);
  expect(mail.text).toMatch(/17:15[\s\S]*U vroeg:.*14:15/);
  const token = /#(\S+)/.exec(mail.text)![1]!;
  for (let i = 0; i < 3; i++) expect((await open(token)).body).toMatchObject({ status: "ALTERNATIVE_PROPOSED", proposal: { open: true } });
  const { id } = (await open(token)).body.proposal!;
  const answers = await Promise.all([answer(token, id, "ACCEPT"), answer(token, id, "ACCEPT")]);
  expect(answers.map((item) => [item.status, item.body.status])).toEqual(Array(2).fill([200, "CONFIRMED"]));
  expect((await activeBlocks(booking.id)).map((block) => block.type)).toEqual(["CONFIRMED", "CONFIRMED"]);
  expect(await answer(token, id, "DECLINE")).toMatchObject({ status: 410, body: { error: { code: "PROPOSAL_CLOSED" } } });
  await work();
  expect(mails("oneri@example.test").filter((subject) => subject.includes("is bevestigd"))).toHaveLength(1);
  const saved = await panel.db.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { rides: true } });
  expect(toLocal(saved.rides[0]!.pickupAt.toISOString()).time).toBe("17:15");
});

it("AC-07, EC-25: ret zamanı hemen bırakır; tam bitiş anında kabul kapalıdır ve worker zamanı bırakır", async () => {
  const declined = await request("ret@example.test", ride(day(4), "14:00"));
  await offer(declined.id, day(4), "16:00");
  expect((await answer(declined.token, (await open(declined.token)).body.proposal!.id, "DECLINE")).body.status).toBe("DECLINED");
  expect(await activeBlocks(declined.id)).toHaveLength(0);

  const late = await request("gec@example.test", ride(day(4), "14:00"));
  await offer(late.id, day(4), "16:00");
  const { id } = (await open(late.token)).body.proposal!;
  await panel.db.$executeRaw`UPDATE blocks SET expires_at = now() WHERE proposal_id = ${id}::uuid`;
  await panel.db.$executeRaw`UPDATE proposals SET created_at = now() - interval '30 minutes', expires_at = now() WHERE id = ${id}::uuid`;
  expect(await answer(late.token, id, "ACCEPT")).toMatchObject({ status: 410 });
  await work();
  await work();
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ status: "EXPIRED" });
  expect(await activeBlocks(late.id)).toHaveLength(0);
  expect(mails("gec@example.test")).toContain(`Ons voorstel voor aanvraag ${late.ref} is verlopen`);
});

it("EC-27: yanıt süresi kalmayan öneri gönderilmez; talep değişmez", async () => {
  const booking = await request("dar@example.test", ride(day(5), "14:00"));
  await panel.db.operationSetting.updateMany({ data: { minimumNoticeMinutes: 60 * 24 * 6 } });
  const soon = addDays(today(), 3);
  const result = await offer(booking.id, soon, "14:00");
  await panel.db.operationSetting.updateMany({ data: { minimumNoticeMinutes: 120 } });
  expect(result).toMatchObject({ status: 409, body: { error: { code: "NO_REPLY_TIME" } } });
  expect(await panel.db.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ status: "PENDING" });
});

it("AC-08, EC-08: onaylı iş varken gün kapatılamaz ve saat bloke edilemez; istisna komşu günü değiştirmez", async () => {
  const booking = await request("gun@example.test", ride(day(6), "14:00"));
  await confirm(owner, booking);
  const close = (from: string) => panel.call(exceptions.POST, "POST", { as: admin, body: { kind: "CLOSED", dateFrom: from, dateTo: from, startMinute: null, endMinute: null, resourceId: null, reason: null } });
  expect(await close(day(6))).toMatchObject({ status: 409, body: { error: { code: "EXCEPTION_HAS_RIDES", rides: [{ ref: booking.ref }] } } });
  expect(await panel.call(blocks.POST, "POST", { as: admin, body: { resourceId: null, dateFrom: day(6), dateTo: day(6), startMinute: 840, endMinute: 900, reason: "Test" } })).toMatchObject({ status: 409, body: { error: { code: "OPEN_RIDES", rides: [{ ref: booking.ref }] } } });
  expect(await close(day(7))).toMatchObject({ status: 201 });
  const closed = await request("kapali@example.test", ride(day(7), "14:00"));
  expect(await confirm(owner, closed)).toMatchObject({ status: 409, body: { error: { conflicts: expect.arrayContaining([expect.objectContaining({ kind: "HOURS" })]) } } });
  expect(await confirm(owner, await request("acik@example.test", ride(day(8), "14:00")))).toMatchObject({ status: 200 });
  // Haftalık saat: dışarıda kalan iş önce gösterilir, bilerek korunabilir.
  const weekday = new Date(`${day(6)}T12:00:00Z`).getUTCDay() || 7;
  const hours = (keepRides: boolean) => panel.call(week.PUT, "PUT", { as: admin, body: { weekday, validFrom: day(6), hours: [{ startMinute: 480, endMinute: 720 }], keepRides } });
  expect(await hours(false)).toMatchObject({ status: 409, body: { error: { code: "HOURS_AFFECT_RIDES", rides: [{ ref: booking.ref }] } } });
  expect(await hours(true)).toMatchObject({ status: 200 });
  expect(await activeBlocks(booking.id)).toHaveLength(2);
});

it("AC-09: gösterim açıkken yalnız boş saatler sunulur ve kabul edilir; kapalıyken takvim açıklanmaz", async () => {
  await confirm(owner, await request("gorunur@example.test", ride(day(9), "14:00")));
  const ask = () => panel.call<{ visible: boolean; starts?: string[] }>(availability.POST, "POST", { as: newClient(), body: { locale: "NL", points: [brink, utrecht], date: day(9), passengers: 2 } });
  expect((await ask()).body).toEqual({ visible: false });
  const set = async (showAvailability: boolean) => {
    const { revision, ...current } = await customerSettings(panel.db);
    return panel.call(settings.PUT, "PUT", { as: admin, revision, body: { ...current, showAvailability } });
  };
  // Kapalıyken alınan fiyat, açıldıktan sonra gönderilir: saat dolu, yakın saatler önerilir.
  const old = await createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, [ride(day(9), "14:00")], "NL");
  expect(await set(true)).toMatchObject({ status: 200 });
  const { body } = await ask();
  const times = body.starts!.map((at) => toLocal(at).time);
  expect(body.visible).toBe(true);
  expect(times).toContain("10:00");
  expect(times).not.toContain("14:00");
  expect(JSON.stringify(body)).not.toMatch(/EG-|Auto|Chauffeur/);
  const late = await panel.call(bookings.POST, "POST", { as: newClient(), body: { ...person, email: "gecti@example.test", quoteId: old.quoteId } });
  expect(late).toMatchObject({ status: 409, body: { error: { code: "TIME_TAKEN", ride: 0 } } });
  expect((late.body.error as unknown as { starts: string[] }).starts.length).toBeGreaterThan(0);
  await expect(createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, [ride(day(9), "14:00")], "NL")).rejects.toMatchObject({ details: { issues: [{ problem: "TAKEN" }] } });
  await set(false);
  expect((await ask()).body).toEqual({ visible: false });
});

it("AC-10, EC-10: elle girilen yolculukta özel fiyat neden ister, kabul kaydı ve boş sürüş ayrı durur", async () => {
  const body = (prices?: unknown[]) => ({ locale: "NL", rides: [ride(day(10), "09:00")], prices });
  expect(await panel.call(staffQuotes.POST, "POST", { as: owner, body: body([{ cents: 5000, reason: "" }]) })).toMatchObject({ status: 400 });
  const quote = await panel.call<QuoteView>(staffQuotes.POST, "POST", { as: owner, body: body([{ cents: 5000, reason: "Vaste klant" }]) });
  expect(quote.body.totalCents).toBe(5000);
  const input = { quoteId: quote.body.quoteId, customerId: null, name: "Bel Klant", email: "bel@example.test", phone: "0612345678", locale: "NL", paymentChoice: "IN_VEHICLE", inVehicleMethod: "CASH", acceptanceMethod: "PHONE", acceptanceNote: "Gebeld om 10:00", internalNote: null, accepted: true, sendMail: true, assignments: [crew] };
  expect(await panel.call(manual.POST, "POST", { as: owner, body: { ...input, accepted: false } })).toMatchObject({ status: 400 });
  const saved = await panel.call<{ id: string }>(manual.POST, "POST", { as: owner, body: input });
  expect(saved.status).toBe(201);
  const detail = await getRequest(panel.db, currentDrive(), saved.body.id);
  expect(detail).toMatchObject({ status: "CONFIRMED", source: "MANUAL", acceptanceMethod: "PHONE", acceptanceNote: "Gebeld om 10:00", recordedBy: "Eigenaar", totalCents: 5000 });
  expect(detail.rides[0]).toMatchObject({ standardCents: 6000, manualReason: "Vaste klant", planning: { approach: { metres: 2000 }, onward: { metres: 20_000 }, costs: { known: false, totalMetres: 42_000 } } });
  await work();
  expect(mails("bel@example.test")).toEqual([expect.stringContaining(`Uw rit ${detail.ref} is bevestigd`)]);
});
