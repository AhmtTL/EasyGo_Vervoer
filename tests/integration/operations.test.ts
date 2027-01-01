import { afterAll, beforeAll, expect, it } from "vitest";
import * as policies from "@/app/api/v1/admin/cancellation-policies/route";
import * as policy from "@/app/api/v1/admin/cancellation-policies/[id]/route";
import * as publish from "@/app/api/v1/admin/cancellation-policies/[id]/publish/route";
import * as costs from "@/app/api/v1/admin/costs/route";
import * as places from "@/app/api/v1/admin/popular-places/route";
import * as place from "@/app/api/v1/admin/popular-places/[id]/route";
import * as move from "@/app/api/v1/admin/popular-places/[id]/move/route";
import * as review from "@/app/api/v1/admin/region-review/route";
import * as areas from "@/app/api/v1/admin/service-areas/route";
import * as area from "@/app/api/v1/admin/service-areas/[id]/route";
import { freezeTerms } from "@/domain/cancellation";
import { listAudit } from "@/server/audit-view";
import { currentPolicy, listPolicies } from "@/server/cancellation-policy";
import { currentOperation, listAreas, listPlaces } from "@/server/operations";
import { openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let owner: Awaited<ReturnType<Panel["staff"]>>;
let admin: Awaited<ReturnType<Panel["staff"]>>;
beforeAll(async () => {
  panel = await openPanel();
  owner = await panel.staff("OWNER", "Anna");
  admin = await panel.staff("ADMIN", "Bram");
});
afterAll(() => panel?.test.drop());

it("AC-16: K2 €20'den €18'e iner; eski teklif €20 kalır, diğer kademeler değişmez", async () => {
  const { db, call } = panel;
  const pickupAt = new Date("2027-02-10T13:00:00Z");
  const quoted = freezeTerms((await currentPolicy(db)).policy, 17_000, pickupAt);
  await call(policies.POST, "POST", { as: admin.client });
  let draft = (await listPolicies(db)).draft!;
  const rules = { enabled: true, freeMinutes: 120, rateBps: 1500 };
  const put = (body: object) => call(policy.PUT, "PUT", { as: admin.client, id: draft.id, revision: draft.revision, body });
  // AT-5: eksik satır, %101 ve negatif tutar.
  for (const wrong of [{ ...rules, capsCents: [1500, 1800, 3000] }, { ...rules, rateBps: 10_100, capsCents: [1500, 1800, 3000, 5000] }, { ...rules, capsCents: [1500, -1, 3000, 5000] }]) {
    expect((await put(wrong)).status).toBe(422);
  }
  expect((await put({ ...rules, capsCents: [1500, 1800, 3000, 5000] })).status).toBe(200);
  draft = (await listPolicies(db)).draft!;
  expect(freezeTerms((await currentPolicy(db)).policy, 17_000, pickupAt).visibleLimitCents).toBe(2000);
  const release = (as = owner.client) => call(publish.POST, "POST", { as, id: draft.id, revision: draft.revision });
  expect((await release(admin.client)).status).toBe(403);
  expect((await release()).status).toBe(200);
  const now = await currentPolicy(db);
  expect(now.policy.capsCents).toEqual([1500, 1800, 3000, 5000]);
  expect([quoted.visibleLimitCents, freezeTerms(now.policy, 17_000, pickupAt).visibleLimitCents]).toEqual([2000, 1800]);
  const { rows } = await listAudit(db, { group: "fares" });
  expect(rows[0]).toMatchObject({ action: "policy.published", actor: "Anna", changes: [{ key: "k2Cents", before: 2000, after: 1800 }] });
});

it("maliyet sürümlenir; eski revizyon yazamaz, boş değer sıfır sayılmaz", async () => {
  const { call, db } = panel;
  const current = await call<{ version: number; perKmCents: number | null }>(costs.GET, "GET", { as: admin.client });
  expect(current.body.perKmCents).toBeNull();
  const save = () => call(costs.PUT, "PUT", { as: admin.client, revision: current.body.version, body: { perKmCents: 40, perHourCents: null, extraPerRideCents: null } });
  expect((await save()).status).toBe(200);
  expect((await save()).status).toBe(412);
  expect(await db.costSetting.findFirstOrThrow({ orderBy: { version: "desc" } })).toMatchObject({ perKmCents: 40, perHourCents: null });
});

it("bölge dışı kontrol değişince diğer işletme ayarları korunur", async () => {
  const { call, db } = panel;
  const before = await currentOperation(db);
  expect((await call(review.PUT, "PUT", { as: admin.client, revision: before.version, body: { reviewOutOfRegion: !before.reviewOutOfRegion } })).status).toBe(200);
  const after = await currentOperation(db);
  expect(after).toMatchObject({ version: before.version + 1, reviewOutOfRegion: !before.reviewOutOfRegion, bufferMinutes: before.bufferMinutes, minimumNoticeMinutes: before.minimumNoticeMinutes, slotMinutes: before.slotMinutes });
});

it("bölge: kod tek bölgeye aittir, ad tekrarlanmaz, merkez kapatılamaz", async () => {
  const { call, db } = panel;
  const base = (await listAreas(db)).find((item) => item.isBase)!;
  expect(base.settlements).toEqual([{ code: "1092", name: "Baarn" }]);
  const add = (body: object) => call(areas.POST, "POST", { as: admin.client, body: { name: "Zeist", isCore: false, active: true, settlements: [], ...body } });
  expect((await add({ settlements: [{ code: "1092", name: "Baarn" }] })).body.error?.code).toBe("SETTLEMENT_IN_USE");
  expect((await add({ name: "baarn" })).body.error?.code).toBe("NAME_IN_USE");
  expect((await add({ settlements: [{ code: "12", name: "X" }] })).body.error?.field).toBe("settlements");
  expect((await add({})).status).toBe(201);
  const closed = await call(area.PUT, "PUT", { as: admin.client, id: base.id, revision: base.revision, body: { name: base.name, isCore: true, active: false, settlements: base.settlements } });
  expect(closed.body.error?.code).toBe("BASE_AREA");
});

it("popüler yer konumsuz gösterilemez; sıra değişir", async () => {
  const { call, db } = panel;
  const text = { NL: "Station", EN: "Station", TR: "İstasyon" };
  const input = { address: "Stationsplein 1", latitude: null, longitude: null, active: true, names: text, meetingPoints: { NL: null, EN: null, TR: null } };
  expect((await call(places.POST, "POST", { as: admin.client, body: input })).body.error?.field).toBe("latitude");
  const created = await call<{ id: string }>(places.POST, "POST", { as: admin.client, body: { ...input, latitude: 52.2094, longitude: 5.2849 } });
  expect(created.status).toBe(201);
  const order = async () => (await listPlaces(db)).map((item) => item.id);
  const last = (await order()).length - 1;
  expect((await order())[last]).toBe(created.body.id);
  expect((await call(move.POST, "POST", { as: admin.client, id: created.body.id, body: { direction: "up" } })).status).toBe(200);
  expect((await order())[last - 1]).toBe(created.body.id);
  const saved = (await listPlaces(db)).find((item) => item.id === created.body.id)!;
  expect((await call(place.PUT, "PUT", { as: admin.client, id: saved.id, revision: saved.revision, body: { ...input, active: false } })).status).toBe(200);
  expect((await db.popularPlace.findUniqueOrThrow({ where: { id: saved.id } })).verifiedAt).toBeNull();
});
