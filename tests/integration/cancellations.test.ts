import { afterAll, beforeAll, expect, it } from "vitest";
import * as approve from "@/app/api/v1/admin/bookings/[id]/approve/route";
import * as decide from "@/app/api/v1/admin/cancellations/[id]/decision/route";
import * as evidence from "@/app/api/v1/admin/cancellations/[id]/evidence/route";
import * as answer from "@/app/api/v1/admin/disputes/[id]/route";
import * as openFile from "@/app/api/v1/admin/evidence/[id]/route";
import * as closeIncident from "@/app/api/v1/admin/incidents/[id]/route";
import * as byHand from "@/app/api/v1/admin/refunds/[id]/manual/route";
import * as retry from "@/app/api/v1/admin/refunds/[id]/retry/route";
import * as staffCancel from "@/app/api/v1/admin/rides/[id]/cancel/route";
import * as incident from "@/app/api/v1/admin/rides/[id]/incident/route";
import * as move from "@/app/api/v1/admin/rides/[id]/move/route";
import * as settle from "@/app/api/v1/admin/rides/[id]/settle/route";
import * as bookings from "@/app/api/v1/bookings/route";
import * as view from "@/app/api/v1/bookings/view/route";
import * as start from "@/app/api/v1/payments/start/route";
import * as guestCancel from "@/app/api/v1/rides/cancel/route";
import * as dispute from "@/app/api/v1/rides/dispute/route";
import * as webhook from "@/app/api/v1/webhooks/mollie/route";
import { TERMS_VERSION } from "@/domain/contact";
import { addDays, today } from "@/domain/local-time";
import type { TripRide } from "@/domain/trip";
import { fakeCheckout } from "@/integrations/checkout";
import { fixtureLocations } from "@/integrations/locations";
import { fixtureRouter } from "@/integrations/routing";
import type { BookingView } from "@/server/bookings";
import { cancelRides, getCancellation, listReviewable } from "@/server/cancellations";
import { listReviews } from "@/server/finance";
import { openDifferences, reconcile } from "@/server/refunds";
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
const back = (offset: number, time: string) => ride(offset, time, { kind: "RETURN", points: [utrecht, brink] });
const guest = () => newClient();
const work = () => runOnce({ db: panel.db, mailer: panel.mailer, workerId: "test", checkRecipient: "info@example.test", appUrl: "http://localhost:47300", secret: process.env.BETTER_AUTH_SECRET! });
const subjects = (to: string) => panel.mailer.sent.filter((mail) => mail.to === to).map((mail) => mail.subject);
const notify = (id: string) => webhook.POST(new Request("http://localhost:47300/api/v1/webhooks/mollie", { method: "POST", body: new URLSearchParams({ id }) }));

async function confirmed(name: string, rides: TripRide[], choice: "ONLINE" | "CASH" = "ONLINE") {
  const email = `${name}@example.test`;
  const quote = await createQuote(panel.db, { locations: fixtureLocations, route: fixtureRouter }, rides, "NL");
  const { body } = await panel.call<{ ref: string; token: string }>(bookings.POST, "POST", {
    as: guest(),
    body: { name: "Sara de Vries", phone: "06 12 34 56 78", email, locale: "NL", paymentChoice: choice === "ONLINE" ? "ONLINE" : "IN_VEHICLE", inVehicleMethod: choice === "ONLINE" ? null : choice, termsVersion: TERMS_VERSION, accepted: true, quoteId: quote.quoteId },
  });
  const found = await panel.db.booking.findUniqueOrThrow({ where: { ref: body.ref } });
  expect((await panel.call(approve.POST, "POST", { as: admin, id: found.id, revision: found.revision, body: { assignments: rides.map(() => crew) } })).status).toBe(200);
  await work();
  const booking = await panel.db.booking.findUniqueOrThrow({ where: { id: found.id }, include: { rides: { orderBy: { seq: "asc" }, include: { acceptedQuoteRide: true } } } });
  return { id: booking.id, ref: body.ref, email, rides: booking.rides, totalCents: quote.totalCents, token: body.token };
}
type Booked = Awaited<ReturnType<typeof confirmed>>;
/** Çevrim içi ödemeyi tamamlar ve sağlayıcıdaki kimliğini döndürür. */
async function paid(booking: Booked) {
  const link = /betalen#(\S+)/.exec(panel.mailer.sent.findLast((mail) => mail.to === booking.email)!.text)![1];
  const { body } = await panel.call<{ url: string }>(start.POST, "POST", { as: guest(), body: { token: link } });
  const id = body.url.split("/").at(-1)!;
  await fakeCheckout()!.settle(id, { status: "PAID" });
  await notify(id);
  return id;
}
const shown = async (booking: Booked) => (await panel.call<BookingView>(view.POST, "POST", { as: guest(), body: { token: booking.token } })).body;
const cancel = (booking: Booked, indexes: number[], free = true) => panel.call<BookingView>(guestCancel.POST, "POST", { as: guest(), body: { token: booking.token, rideIds: indexes.map((index) => booking.rides[index]!.id), free, reason: null } });
/** Ücretsiz sürenin bitişine göre verilen saniyede ulaşan bildirim. */
async function cancelAt(booking: Booked, seconds: number, rides = booking.rides) {
  const receivedAt = new Date(rides[0]!.acceptedQuoteRide.freeUntil.getTime() + seconds * 1000);
  await panel.db.$transaction((tx) => cancelRides(tx, booking.id, { rideIds: rides.map((item) => item.id), initiator: "CUSTOMER", receivedAt, reason: "Plannen gewijzigd" }));
  return panel.db.cancellation.findUniqueOrThrow({ where: { rideId: rides[0]!.id } });
}
const pdf = Buffer.from("%PDF-1.4 bewijs").toString("base64");
const prove = (id: string, netLossCents: number, content = pdf) => panel.call(evidence.POST, "POST", { as: admin, id, body: { name: "bon.pdf", content, note: "Brandstof", netLossCents } });
const judge = async (id: string, feeCents: number, reason: string | null = "Brandstof al gemaakt") => panel.call(decide.POST, "POST", { as: admin, id, revision: (await panel.db.cancellation.findUniqueOrThrow({ where: { id } })).revision, body: { feeCents, reason } });
const refundsOf = (rideId: string) => panel.db.refund.findMany({ where: { rideId }, orderBy: { createdAt: "asc" } });
const credits = (bookingId: string) => panel.db.document.count({ where: { bookingId, type: "CREDIT_NOTE" } });
const activeBlocks = (rideId: string) => panel.db.block.count({ where: { rideId, active: true } });
const act = async (handler: unknown, rideId: string, body: object) => panel.call<{ id: string }>(handler, "POST", { as: admin, id: rideId, revision: (await panel.db.ride.findUniqueOrThrow({ where: { id: rideId } })).revision, body });

it("AC-15, EC-23: zamanında iptal tek yolculuğu bırakır, yalnız onun parasını bir kez geri verir", async () => {
  const booking = await confirmed("optijd", [ride(0, "10:00"), back(0, "18:00")]);
  await paid(booking);
  const [out, home] = booking.rides as [Booked["rides"][0], Booked["rides"][0]];
  expect((await cancel(booking, [0], false)).body.error?.code).toBe("TERMS_MOVED");
  const result = await cancel(booking, [0]);
  expect(result.status).toBe(200);
  expect(result.body.rides.map((item) => item.status)).toEqual(["CANCELLED", "CONFIRMED"]);
  expect([await activeBlocks(out.id), (await activeBlocks(home.id)) > 0]).toEqual([0, true]);
  // Yinelenen istek ikinci iptal veya iade açmaz.
  await Promise.all([cancel(booking, [0]), cancel(booking, [0])]);
  await work();
  await work();
  expect(await refundsOf(out.id)).toMatchObject([{ status: "SUCCEEDED", channel: "PROVIDER", amountCents: out.acceptedQuoteRide.grossCents }]);
  expect(await refundsOf(home.id)).toEqual([]);
  expect(await credits(booking.id)).toBe(1);
  const after = await shown(booking);
  expect(after).toMatchObject({ status: "CONFIRMED", payment: { openCents: 0 } });
  expect(after.rides[0]!.cancellation).toMatchObject({ decision: "FREE", refund: "full", feeCents: 0 });
  expect(subjects(booking.email).slice(-2).toSorted()).toEqual([`Terugbetaling voor rit ${booking.ref}`, `Uw rit ${booking.ref} is geannuleerd`]);
  const credit = await panel.db.document.findFirstOrThrow({ where: { bookingId: booking.id, type: "CREDIT_NOTE" }, include: { previousDocument: true } });
  expect([credit.number, credit.previousDocument?.type]).toEqual([expect.stringMatching(/^C\d{4}-\d{4}$/), "INVOICE"]);
});

it("AC-16, EC-15: son ücretsiz an dahildir; bir saniye sonrası incelemeye gider ve ücret kesilmez", async () => {
  const onTime = await confirmed("tam", [ride(1, "10:00")]);
  expect(await cancelAt(onTime, 0)).toMatchObject({ decisionStatus: "FREE", feeCents: 0 });
  const late = await confirmed("gec", [ride(1, "18:00")]);
  await paid(late);
  const item = await cancelAt(late, 1);
  expect(item).toMatchObject({ decisionStatus: "REVIEW", feeCents: null });
  await work();
  expect(await refundsOf(late.rides[0]!.id)).toEqual([]);
  expect((await shown(late)).rides[0]!.cancellation).toMatchObject({ decision: "REVIEW", refund: "reviewing", dueCents: null });
  // Ödeme alınmadıysa iade vaadi yoktur.
  expect((await shown(onTime)).rides[0]!.cancellation).toMatchObject({ refund: null });
  expect(subjects(late.email).at(-1)).toBe(`Annulering van rit ${late.ref}`);
});

it("AC-17, EC-24: kesinti kanıtı ve görünen sınırı aşamaz; yeni iş incelemede görünür", async () => {
  const booking = await confirmed("zarar", [ride(2, "14:00")]);
  await paid(booking);
  const [only] = booking.rides as [Booked["rides"][0]];
  const { id } = await cancelAt(booking, 60);
  const limit = only.acceptedQuoteRide.visibleLimitCents;
  const loss = limit - 100;
  expect((await judge(id, 1)).body.error?.code).toBe("CAP_EXCEEDED");
  expect((await prove(id, loss, Buffer.from("geen echt bestand").toString("base64"))).body.error?.code).toBe("FILE_INVALID");
  expect((await prove(id, loss)).status).toBe(201);
  // Bildirim yeni işten önce ulaşmıştır; test süreyi ileri aldığı için geri çekilir.
  await panel.db.cancellation.update({ where: { id }, data: { receivedAt: new Date() } });
  const replacement = await confirmed("yerine", [ride(2, "14:00")]);
  const detail = await getCancellation(panel.db, id);
  expect(detail.replacements.map((entry) => entry.ref)).toEqual([replacement.ref]);
  const file = detail.evidence[0]!.id;
  expect([(await panel.call(openFile.GET, "GET", { as: admin, id: file })).status, (await panel.call(openFile.GET, "GET", { id: file })).status]).toEqual([200, 401]);
  expect((await judge(id, loss + 1)).body.error?.code).toBe("CAP_EXCEEDED");
  expect((await judge(id, loss, null)).body.error).toMatchObject({ code: "INVALID_INPUT", field: "reason" });
  expect((await panel.call(decide.POST, "POST", { as: admin, id, revision: 0, body: { feeCents: loss, reason: "x" } })).status).toBe(412);
  expect((await judge(id, loss)).status).toBe(200);
  expect((await judge(id, 0)).body.error?.code).toBe("ALREADY_DECIDED");
  await work();
  const due = booking.totalCents - loss;
  expect(await refundsOf(only.id)).toMatchObject([{ status: "SUCCEEDED", amountCents: due }]);
  expect((await shown(booking)).rides[0]!.cancellation).toMatchObject({ decision: "CHARGED", feeCents: loss, dueCents: due, refund: "partial" });
  expect(subjects(booking.email)).toContain(`Onze beslissing over rit ${booking.ref}`);

  // İtiraz haklı bulunursa yalnız fark ayrıca geri verilir.
  const object = () => panel.call(dispute.POST, "POST", { as: guest(), body: { token: booking.token, rideId: only.id, message: "Er was een nieuwe rit." } });
  expect((await object()).status).toBe(201);
  expect((await object()).body.error?.code).toBe("DISPUTE_EXISTS");
  const [opened] = (await listReviewable(panel.db)).disputes;
  expect((await panel.call(answer.POST, "POST", { as: admin, id: opened!.id, body: { feeCents: loss + 1, resolution: "x" } })).body.error?.code).toBe("CAP_EXCEEDED");
  expect((await panel.call(answer.POST, "POST", { as: admin, id: opened!.id, body: { feeCents: 0, resolution: "U heeft gelijk." } })).status).toBe(200);
  await work();
  expect((await refundsOf(only.id)).map((item) => [item.status, item.amountCents])).toEqual([["SUCCEEDED", due], ["SUCCEEDED", loss]]);
  expect(await credits(booking.id)).toBe(2);
});

it("iki yolculukta sınır ayrı ayrı uygulanır; kanıt yoksa tamamı geri verilir", async () => {
  const booking = await confirmed("ikisi", [ride(3, "10:00"), back(3, "18:00")]);
  await paid(booking);
  await cancelAt(booking, 1, [booking.rides[0]!]);
  await cancelAt(booking, 1, [booking.rides[1]!]);
  const [first, second] = await Promise.all(booking.rides.map((item) => panel.db.cancellation.findUniqueOrThrow({ where: { rideId: item.id } })));
  await prove(first!.id, 100_000);
  const limit = booking.rides[0]!.acceptedQuoteRide.visibleLimitCents;
  expect((await judge(first!.id, limit + 1)).body.error?.code).toBe("CAP_EXCEEDED");
  expect((await judge(first!.id, limit)).status).toBe(200);
  expect((await judge(second!.id, 0, null)).status).toBe(200);
  await work();
  expect(await refundsOf(booking.rides[0]!.id)).toMatchObject([{ amountCents: booking.rides[0]!.acceptedQuoteRide.grossCents - limit }]);
  expect(await refundsOf(booking.rides[1]!.id)).toMatchObject([{ amountCents: booking.rides[1]!.acceptedQuoteRide.grossCents }]);
  expect((await shown(booking)).status).toBe("CANCELLED");
});

it("EC-17: yanıtı kaybolan iade yeniden gönderilmez; reddedilen iade bir kez yinelenir", async () => {
  const lost = await confirmed("kayip", [ride(4, "10:00")]);
  const payment = await paid(lost);
  await fakeCheckout()!.settle(payment, { nextRefund: "LOST" });
  await cancel(lost, [0]);
  await work();
  const [open] = await refundsOf(lost.rides[0]!.id);
  expect([open!.status, open!.failureCode, await credits(lost.id)]).toEqual(["REQUESTED", "NO_ANSWER", 0]);
  await panel.db.refund.update({ where: { id: open!.id }, data: { updatedAt: new Date(Date.now() - 3 * 60_000) } });
  await work();
  expect((await refundsOf(lost.rides[0]!.id)).map((item) => item.status)).toEqual(["SUCCEEDED"]);
  expect(await fakeCheckout()!.refunds(payment)).toHaveLength(1);

  const refused = await confirmed("red", [ride(4, "18:00")]);
  await fakeCheckout()!.settle(await paid(refused), { nextRefund: "FAILED" });
  await cancel(refused, [0]);
  await work();
  const [failed] = await refundsOf(refused.rides[0]!.id);
  expect(failed!.status).toBe("FAILED");
  expect((await shown(refused)).rides[0]!.cancellation?.refund).toBe("failed");
  expect((await panel.call(retry.POST, "POST", { as: admin, id: failed!.id })).status).toBe(201);
  expect((await panel.call(retry.POST, "POST", { as: admin, id: failed!.id })).body.error?.code).toBe("REFUND_DONE");
  await work();
  expect((await refundsOf(refused.rides[0]!.id)).map((item) => item.status)).toEqual(["FAILED", "SUCCEEDED"]);
  expect(await credits(refused.id)).toBe(1);
});

it("işletme iptalinde kesinti yoktur; araçta alınan para kanıt notuyla elle iade edilir", async () => {
  const booking = await confirmed("nakit", [ride(5, "14:00")], "CASH");
  const [only] = booking.rides as [Booked["rides"][0]];
  await panel.call(settle.POST, "POST", { as: admin, id: only.id, body: { method: "CASH", amountCents: booking.totalCents, terminalRef: null, received: true } });
  expect((await act(staffCancel.POST, only.id, { initiator: "COMPANY", receivedAt: null, reason: "Auto defect" })).status).toBe(200);
  await work();
  const [refund] = await refundsOf(only.id);
  expect(refund).toMatchObject({ channel: "BANK", status: "REQUESTED", amountCents: booking.totalCents });
  expect(await credits(booking.id)).toBe(0);
  expect((await panel.call(byHand.POST, "POST", { as: admin, id: refund!.id, body: { evidenceNote: " " } })).status).toBe(400);
  expect((await panel.call(byHand.POST, "POST", { as: admin, id: refund!.id, body: { evidenceNote: "Overboeking 42" } })).status).toBe(200);
  expect((await panel.call(byHand.POST, "POST", { as: admin, id: refund!.id, body: { evidenceNote: "Overboeking 42" } })).body.error?.code).toBe("REFUND_OPEN");
  expect(await credits(booking.id)).toBe(1);
});

it("EC-30: gelmeyen müşteride geç iptal kuralı işlemez; para kararı elle verilir", async () => {
  const booking = await confirmed("gelmedi", [ride(6, "14:00")]);
  await paid(booking);
  const [only] = booking.rides as [Booked["rides"][0]];
  expect((await act(incident.POST, only.id, { kind: "NO_SHOW", reason: "Niemand thuis" })).body.error?.code).toBe("PICKUP_AHEAD");
  await panel.db.ride.update({ where: { id: only.id }, data: { pickupAt: new Date(Date.now() - 600_000) } });
  expect((await cancel(booking, [0])).body.error?.code).toBe("RIDE_STARTED");
  expect((await act(incident.POST, only.id, { kind: "NO_SHOW", reason: "Niemand thuis" })).status).toBe(201);
  expect([await panel.db.cancellation.count({ where: { rideId: only.id } }), (await refundsOf(only.id)).length, await activeBlocks(only.id)]).toEqual([0, 0, 0]);
  const { id } = await panel.db.rideIncident.findFirstOrThrow({ where: { rideId: only.id } });
  const close = (refundCents: number) => panel.call(closeIncident.POST, "POST", { as: admin, id, body: { refundCents, resolution: "Helft terug" } });
  expect((await close(booking.totalCents + 1)).body.error?.code).toBe("CAP_EXCEEDED");
  expect((await close(1_000)).status).toBe(200);
  expect((await close(1_000)).body.error?.code).toBe("ALREADY_DECIDED");
  await work();
  expect(await refundsOf(only.id)).toMatchObject([{ status: "SUCCEEDED", amountCents: 1_000, cancellationId: null }]);
});

it("EC-31: ters ibraz incelemeye gider, ikinci iadeyi durdurur ve karşılaştırmada fark bırakır", async () => {
  const booking = await confirmed("ters", [ride(7, "14:00")]);
  const payment = await paid(booking);
  await fakeCheckout()!.settle(payment, { chargedBackCents: booking.totalCents });
  await notify(payment);
  await notify(payment);
  expect((await listReviews(panel.db)).filter((item) => item.booking?.ref === booking.ref).map((item) => item.kind)).toEqual(["CHARGEBACK"]);
  await cancel(booking, [0]);
  await work();
  expect(await refundsOf(booking.rides[0]!.id)).toEqual([]);
  expect(await panel.db.settlement.count({ where: { bookingId: booking.id } })).toBe(1);
  const period = { start: new Date(Date.now() - 3_600_000), end: new Date(Date.now() + 1_000) };
  await reconcile(panel.db, () => fakeCheckout()!, period);
  await reconcile(panel.db, () => fakeCheckout()!, period);
  const [difference, ...rest] = await openDifferences(panel.db);
  expect([difference!.expectedCents - difference!.providerCents, rest.length]).toEqual([booking.totalCents, 0]);
});

it("saat değişikliği fiyatı korur, yeni koşulları dondurur ve dolu saate izin vermez", async () => {
  const booking = await confirmed("saat", [ride(8, "10:00")]);
  const busy = await confirmed("dolu", [ride(8, "16:00")]);
  const [only] = booking.rides as [Booked["rides"][0]];
  const date = addDays(today(), 18);
  expect((await act(move.POST, only.id, { date, time: "12:00" })).status).toBe(400);
  expect((await act(move.POST, only.id, { date, time: "16:00", agreed: true })).status).toBe(409);
  expect((await act(move.POST, only.id, { date, time: "12:00", agreed: true })).status).toBe(200);
  const moved = await panel.db.ride.findUniqueOrThrow({ where: { id: only.id }, include: { acceptedQuoteRide: true } });
  expect(moved.pickupAt.getTime() - only.pickupAt.getTime()).toBe(2 * 3_600_000);
  expect(moved.acceptedQuoteRide.grossCents).toBe(only.acceptedQuoteRide.grossCents);
  expect(moved.acceptedQuoteRide.freeUntil.getTime() - only.acceptedQuoteRide.freeUntil.getTime()).toBe(2 * 3_600_000);
  await work();
  expect(subjects(booking.email).at(-1)).toBe(`Nieuwe tijd voor rit ${booking.ref}`);
  expect(await activeBlocks(busy.rides[0]!.id)).toBeGreaterThan(0);
});
