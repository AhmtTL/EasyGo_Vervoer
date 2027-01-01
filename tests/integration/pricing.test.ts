import { afterAll, beforeAll, expect, it } from "vitest";
import * as preview from "@/app/api/v1/admin/pricing/preview/route";
import * as routes from "@/app/api/v1/admin/pricing/routes/[id]/route";
import * as versions from "@/app/api/v1/admin/pricing/versions/route";
import * as version from "@/app/api/v1/admin/pricing/versions/[id]/route";
import * as holidays from "@/app/api/v1/admin/pricing/versions/[id]/holidays/route";
import * as publish from "@/app/api/v1/admin/pricing/versions/[id]/publish/route";
import * as newRoute from "@/app/api/v1/admin/pricing/versions/[id]/routes/route";
import { addDays, today } from "@/domain/local-time";
import { priceRide } from "@/domain/pricing";
import { listTariffs, tariffAt, type PricePreview, type TariffView } from "@/server/pricing";
import { openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let owner: Awaited<ReturnType<Panel["staff"]>>;
let admin: Awaited<ReturnType<Panel["staff"]>>;
let area: Record<string, string>;
beforeAll(async () => {
  panel = await openPanel();
  owner = await panel.staff("OWNER", "Anna");
  admin = await panel.staff("ADMIN", "Bram");
  area = Object.fromEntries((await panel.db.serviceArea.findMany()).map((item) => [item.name, item.id]));
});
afterAll(() => panel?.test.drop());

const draftOf = async () => (await listTariffs(panel.db)).draft!;
const open = async () => {
  expect((await panel.call(versions.POST, "POST", { as: admin.client })).status).toBeLessThan(300);
  return draftOf();
};
const body = (draft: TariffView, changes: object) => ({ ...draft, effectiveDate: today(), ...changes });
const save = (draft: TariffView, changes: object, revision = draft.revision) => panel.call(version.PUT, "PUT", { as: admin.client, id: draft.id, revision, body: body(draft, changes) });
const release = (draft: TariffView, as = owner.client) => panel.call(publish.POST, "POST", { as, id: draft.id, revision: draft.revision });
const ride = { metres: 20_000, seconds: 1800, pickupAt: new Date().toISOString() };

it("AC-02 ve EC-10: taslak müşteri fiyatını değiştirmez; yalnız Owner yayımlar; V1 kaydı aynı kalır", async () => {
  const { db, call } = panel;
  const before = await tariffAt(db, new Date());
  expect(priceRide(before.tariff, ride).grossCents).toBe(6000);
  const draft = await open();
  // İkinci "yeni taslak" aynı taslağı açar.
  expect((await open()).id).toBe(draft.id);
  expect((await save(draft, { perKmCents: 350 })).status).toBe(200);
  expect((await tariffAt(db, new Date())).id).toBe(before.id);
  const input = { metres: 20_000, minutes: 30, pickupDate: addDays(today(), 1), pickupTime: "12:00", originAreaId: null, destinationAreaId: null };
  const compared = await call<PricePreview>(preview.POST, "POST", { as: admin.client, body: input });
  expect([compared.body.active?.result.grossCents, compared.body.draft?.result.grossCents]).toEqual([6000, 7000]);

  expect((await release(await draftOf(), admin.client)).status).toBe(403);
  expect((await call(versions.GET, "GET")).status).toBe(401);
  const stale = await draftOf();
  expect((await save(stale, {}, stale.revision - 1)).status).toBe(412);
  expect((await release(stale)).status).toBe(200);
  const after = await tariffAt(db, new Date());
  expect(priceRide(after.tariff, ride).grossCents).toBe(7000);
  expect((await db.pricingVersion.findUniqueOrThrow({ where: { id: before.id } })).perKmCents).toBe(300);
  // Yayımlanmış sürüm artık yazılamaz.
  expect((await save(stale, {}, stale.revision + 1)).body.error?.code).toBe("VERSION_PUBLISHED");
  expect(await db.auditLog.count({ where: { action: "pricing.published", targetId: after.id } })).toBe(1);
});

it("gelecek tarihli sürüm gününe kadar beklemede kalır; aynı güne ikinci sürüm yayımlanmaz", async () => {
  const { db } = panel;
  const date = addDays(today(), 30);
  await open();
  expect((await save(await draftOf(), { perKmCents: 400, effectiveDate: addDays(today(), -1) })).body.error?.code).toBe("DATE_PAST");
  await save(await draftOf(), { perKmCents: 400, effectiveDate: date });
  expect((await release(await draftOf())).status).toBe(200);
  expect((await tariffAt(db, new Date())).tariff.perKmCents).toBe(350);
  expect((await tariffAt(db, new Date(`${addDays(date, 1)}T12:00:00Z`))).tariff.perKmCents).toBe(400);
  expect((await open()).perKmCents).toBe(400);
  await save(await draftOf(), { effectiveDate: date });
  expect((await release(await draftOf())).body.error?.code).toBe("DATE_TAKEN");
});

it("hatalı tarife 422 alır ve hatalı alanların hepsini döndürür", async () => {
  const draft = await draftOf();
  const response = await save(draft, { perKmCents: -1, nightMultiplierBps: 9999, returnDiscountBps: 10_100, insideBaseCents: 0 });
  expect(response.status).toBe(422);
  expect((response.body.error as unknown as { fields: string[] }).fields.sort()).toEqual(["insideBaseCents", "nightMultiplierBps", "perKmCents", "returnDiscountBps"]);
  expect((await draftOf()).revision).toBe(draft.revision);
});

it("AC-11: sabit rota eklenir, çakışan dönem 409 alır ve boş fiyat normal tarifeye döner", async () => {
  const { call, db } = panel;
  const input = { originAreaId: area.Baarn, destinationAreaId: area.Hilversum, direction: "BOTH", priceCents: 3500, active: true, validFrom: null, validTo: null };
  const add = async (changes: object) => {
    const draft = await draftOf();
    return call<{ id: string }>(newRoute.POST, "POST", { as: admin.client, id: draft.id, revision: draft.revision, body: { ...input, ...changes } });
  };
  // Başlangıç verisindeki boş Baarn–Hilversum satırı etkin olmadığı için çakışmaz.
  const first = await add({});
  expect(first.status).toBe(201);
  const clash = await add({ originAreaId: area.Hilversum, destinationAreaId: area.Baarn, direction: "ONE_WAY", priceCents: 3000 });
  expect([clash.status, clash.body.error?.code]).toEqual([409, "ROUTE_OVERLAP"]);
  expect((clash.body.error as unknown as { route: { priceCents: number } }).route.priceCents).toBe(3500);
  expect((await add({ validFrom: "2027-05-02", validTo: "2027-05-01" })).body.error?.field).toBe("validTo");

  const draft = await draftOf();
  const empty = await call(routes.PUT, "PUT", { as: admin.client, id: first.body.id, revision: draft.revision, body: { ...input, priceCents: null } });
  expect(empty.status).toBe(200);
  expect(await db.fixedRoute.findUniqueOrThrow({ where: { id: first.body.id } })).toMatchObject({ priceCents: null, active: false });
});

it("tatil listesi taslağa yazılır; aynı tarih iki kez girilemez; taslak silinince etkin tarife kalır", async () => {
  const { call } = panel;
  const draft = await draftOf();
  const put = (list: object[]) => call(holidays.PUT, "PUT", { as: admin.client, id: draft.id, revision: draft.revision, body: { holidays: list } });
  const day = { date: "2027-04-27", name: "Koningsdag", active: true };
  expect((await put([day, day])).body.error?.field).toBe("date");
  expect((await put([day])).status).toBe(200);
  const changed = await draftOf();
  expect(changed.holidays).toEqual([day]);
  expect((await call(version.DELETE, "DELETE", { as: admin.client, id: changed.id, revision: changed.revision })).status).toBe(200);
  const list = await listTariffs(panel.db);
  expect([list.draft, list.active?.perKmCents]).toEqual([undefined, 350]);
});

it("taslak yokken yayımlanmış rotayı düzenlemek yeni taslak açar, yayımlanan satır değişmez", async () => {
  const { call, db } = panel;
  const latest = (await listTariffs(db)).versions[0]!;
  const inside = latest.routes.find((item) => item.inside)!;
  const input = { originAreaId: inside.originAreaId, destinationAreaId: inside.destinationAreaId, direction: inside.direction, priceCents: 1500, active: true, validFrom: null, validTo: null };
  expect((await call(routes.PUT, "PUT", { as: admin.client, id: inside.id, revision: latest.revision, body: input })).status).toBe(200);
  expect((await draftOf()).insideBaseCents).toBe(1500);
  expect((await db.fixedRoute.findUniqueOrThrow({ where: { id: inside.id } })).priceCents).toBe(1000);
});
