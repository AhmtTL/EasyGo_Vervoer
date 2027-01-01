import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as contact from "@/app/api/v1/contact/route";
import * as suggest from "@/app/api/v1/locations/suggest/route";
import * as preview from "@/app/api/v1/trips/preview/route";
import { addDays, today } from "@/domain/local-time";
import { fixtureLocations } from "@/integrations/locations";
import { visiblePlaces } from "@/server/locations";
import { previewTrip, type TripPreview } from "@/server/trips";
import { runOnce } from "@/worker/runner";
import { newClient, openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let places: Record<string, string>;
beforeAll(async () => {
  panel = await openPanel();
  places = Object.fromEntries((await visiblePlaces(panel.db, "NL")).map(({ label, id }) => [label, id]));
});
afterAll(() => panel?.test.drop());

const address = (ref: string) => `address:${ref}`;
/** Katsayılar kapalı olduğundan hafta günü sonucu değiştirmez. */
const ride = (points: string[], change: object = {}) => ({ kind: "OUT", points, date: addDays(today(), 7), time: "14:00", passengers: 2, ...change });
const ask = (...rides: object[]) => panel.call<TripPreview & { error?: { issues?: object[]; ride?: number } }>(preview.POST, "POST", { as: newClient(), body: { locale: "NL", rides } });
const search = async (q: string, locale: string) => {
  const response = await (suggest.GET as (request: Request, context: object) => Promise<Response>)(new Request(`http://localhost:47300/api/v1/locations/suggest?${new URLSearchParams({ q, locale })}`), { params: Promise.resolve({}) });
  return ((await response.json()) as { places: { id: string; label: string }[] }).places;
};

it("AC-01: popüler yer her dilin adıyla bulunur ve aynı kimliği taşır", async () => {
  const [nl, tr] = [await search("utrecht centraal", "nl"), await search("utrecht merkez", "tr")];
  expect(nl.map((item) => item.label)).toEqual(["Utrecht Centraal"]);
  expect(tr).toMatchObject([{ id: nl[0]!.id, label: "Utrecht Merkez İstasyonu" }]);
  expect((await search("brink baarn", "nl"))[0]).toMatchObject({ id: address("baarn-brink"), label: "Brink" });
  expect(await search("br", "nl")).toEqual([]);
});

it("EC-12: Baarn içi sabit fiyat yerleşim koduyla eşleşir; ara durak standart tarifeye döner", async () => {
  const inside = await ask(ride([places["Station Baarn"]!, address("baarn-brink")]));
  expect(inside.body.rides[0]).toMatchObject({ fixed: true, grossCents: 1000, stops: 0 });
  const withStop = await ask(ride([places["Station Baarn"]!, address("baarn-brink"), address("baarn-laanstraat")]));
  expect(withStop.body.rides[0]).toMatchObject({ fixed: false, metres: 4000, grossCents: 1200, stops: 1 });
  const utrecht = await ask(ride([places["Station Baarn"]!, places["Utrecht Centraal"]!]));
  expect(utrecht.body).toMatchObject({ totalCents: 6000, rides: [{ fixed: false, metres: 20_000, seconds: 1800 }] });
});

it("EC-26: gidiş, dönüş ve ek yolculuk ayrı ayrı fiyatlanır", async () => {
  const [a, b] = [address("baarn-brink"), address("utrecht-croeselaan")];
  const { body } = await ask(ride([a, b]), ride([b, a], { kind: "RETURN", time: "18:00" }), ride([a, b, a], { kind: "EXTRA", time: "20:00" }));
  expect(body.rides.map((item) => item.grossCents)).toEqual([6000, 6000, 12_000]);
  expect(body.totalCents).toBe(24_000);
});

it("EC-02: rota yoksa veya hizmet çökmüşse tutar dönmez", async () => {
  const missing = await ask(ride([address("baarn-brink"), address("denburg-parkstraat")]));
  expect([missing.status, missing.body.error?.code, missing.body.totalCents]).toEqual([422, "ROUTE_NOT_FOUND", undefined]);
  const down = async () => Promise.reject(new Error("kapalı"));
  const trip = [ride([address("baarn-brink"), address("utrecht-croeselaan")])] as Parameters<typeof previewTrip>[2];
  await expect(previewTrip(panel.db, { locations: fixtureLocations, route: down }, trip, "NL")).rejects.toMatchObject({ status: 503, code: "ROUTE_UNAVAILABLE" });
  await expect(previewTrip(panel.db, { locations: { ...fixtureLocations, lookup: down }, route: down }, trip, "NL")).rejects.toMatchObject({ status: 503, code: "LOCATIONS_UNAVAILABLE" });
});

it("sunucu istemcinin denetimine güvenmez", async () => {
  const unknown = await ask(ride([address("uydurma"), address("baarn-brink")], { passengers: 9 }));
  expect(unknown.body.error).toMatchObject({ code: "TRIP_INVALID", issues: [{ field: "passengers", problem: "CAPACITY" }] });
  const invented = await ask(ride([address("uydurma"), address("baarn-brink")]));
  expect(invented.body.error?.issues).toEqual([{ ride: 0, field: "point.0", problem: "PLACE" }]);
  const past = await ask(ride([address("baarn-brink"), address("utrecht-croeselaan")], { date: addDays(today(), -1) }));
  expect(past.body.error?.issues).toEqual([{ ride: 0, field: "time", problem: "TOO_SOON" }]);
});

it("iletişim mesajı bir kez kaydedilir ve işletmeye yanıtlanabilir olarak gider", async () => {
  const { db, call, mailer } = panel;
  const body = { kind: "QUESTION", name: "Sara", email: "sara@example.test", subject: "ride", reference: "eg-test-1", message: "Kan de rit eerder?\n\nDank u", locale: "NL" };
  const key = randomUUID();
  for (let i = 0; i < 2; i++) expect(await call(contact.POST, "POST", { as: newClient(), body, key })).toMatchObject({ status: 202, body: { status: "received" } });
  // Referans başkasınınsa kayda bağlanmaz; yanıt yine aynıdır.
  expect(await db.contactRequest.findMany()).toMatchObject([{ kind: "QUESTION", status: "NEW", bookingId: null }]);

  await runOnce({ db, mailer, workerId: "test", checkRecipient: "info@example.test", appUrl: "http://localhost:47300", secret: "x".repeat(32) });
  const sent = mailer.sent.filter((message) => message.to === "info@example.test");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ replyTo: "sara@example.test", subject: "Bericht via de website · Rit" });
  expect(sent[0]!.text).toContain("Referentie: eg-test-1\n\nKan de rit eerder?\n\nDank u");

  await call(contact.POST, "POST", { as: newClient(), body: { ...body, kind: "COMPLAINT", email: "Reiziger@example.test" } });
  const booking = await db.booking.findFirstOrThrow();
  expect(await db.contactRequest.findFirst({ where: { kind: "COMPLAINT" } })).toMatchObject({ bookingId: booking.id });
});

it("iletişim formu hatalı alanları birlikte bildirir, yabancı kaynağı ve aşırı isteği reddeder", async () => {
  const { call } = panel;
  const body = { kind: "QUESTION", name: "Sara", email: "sara2@example.test", subject: "ride", reference: "", message: "Vraag", locale: "NL" };
  expect((await call<{ error: { fields: string[] } }>(contact.POST, "POST", { as: newClient(), body: { ...body, name: " ", message: "" } })).body.error.fields).toEqual(["name", "message"]);
  expect((await call(contact.POST, "POST", { as: newClient(), body, origin: "https://evil.example" })).status).toBe(403);
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await call(contact.POST, "POST", { as: newClient(), body })).status);
  expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
});
