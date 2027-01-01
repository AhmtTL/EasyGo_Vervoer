import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as block from "@/app/api/v1/admin/blocks/[id]/route";
import * as blocks from "@/app/api/v1/admin/blocks/route";
import * as customer from "@/app/api/v1/admin/customers/[id]/route";
import * as customers from "@/app/api/v1/admin/customers/route";
import * as resource from "@/app/api/v1/admin/resources/[id]/route";
import * as resources from "@/app/api/v1/admin/resources/route";
import { addDays, toLocal } from "@/domain/local-time";
import type { ResourceView } from "@/server/resources";
import { confirmTestRide } from "../fixtures.ts";
import { openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let admin: Awaited<ReturnType<Panel["staff"]>>;
let vehicle: string;
let driver: string;
let rideDay: string;
beforeAll(async () => {
  panel = await openPanel();
  admin = await panel.staff("ADMIN", "Bram");
  vehicle = (await panel.db.vehicle.findFirstOrThrow()).resourceId;
  driver = (await panel.db.driver.findFirstOrThrow()).resourceId;
  rideDay = toLocal((await confirmTestRide(panel.db, vehicle, driver)).pickupAt.toISOString()).date;
});
afterAll(() => panel?.test.drop());

const car = { type: "VEHICLE", name: "Auto 1", licensePlate: null, passengerCapacity: 4, status: "ACTIVE", statusNote: null };
const read = async (id: string) => (await panel.call<ResourceView>(resource.GET, "GET", { as: admin.client, id })).body;
const put = async (id: string, body: object) => panel.call(resource.PUT, "PUT", { as: admin.client, id, body, revision: (await read(id)).revision });
const close = (resourceId: string, dateFrom: string, dateTo: string) => panel.call<{ id: string }>(blocks.POST, "POST", { as: admin.client, body: { resourceId, dateFrom, dateTo, reason: "Onderhoud" } });

it("KU-02: Admin şoför ekler; yinelenen istek tek kayıt ve tek kaynak üretir, hesap açmaz", async () => {
  const { db, call } = panel;
  const before = [await db.user.count(), await db.resource.count()];
  const key = randomUUID();
  const body = { resource: { type: "DRIVER", name: "Elif Kaya", phone: "06 12345678", active: true } };
  const add = () => call<{ id: string }>(resources.POST, "POST", { as: admin.client, key, body });
  const [first, second] = await Promise.all([add(), add()]);
  expect([first.status, second.status]).toEqual([201, 201]);
  expect(first.body.id).toBe(second.body.id);
  expect([await db.user.count(), await db.resource.count()]).toEqual([before[0], before[1]! + 1]);
  const list = (await call<{ resources: ResourceView[] }>(resources.GET, "GET", { as: admin.client })).body.resources;
  expect(list.filter((item) => item.name === "Elif Kaya")).toMatchObject([{ type: "DRIVER", phone: "+31612345678", hasAccount: false, now: "free" }]);

  // Aynı telefon uyarı verir; bilerek devam edilebilir.
  const similar = { resource: { type: "DRIVER", name: "E. Kaya", phone: "+31 6 1234 5678", active: true } };
  expect((await call(resources.POST, "POST", { as: admin.client, body: similar })).body.error?.code).toBe("POSSIBLE_DUPLICATE");
  expect((await call(resources.POST, "POST", { as: admin.client, body: { ...similar, allowDuplicate: true } })).status).toBe(201);
});

it("EC-32 ve KU-07: bağlı işi olan tek araç ve şoför kapanmaz; işler listelenir ve korunur", async () => {
  const { db } = panel;
  const snapshot = async () => JSON.stringify([await db.ride.findMany(), await db.rideAssignment.findMany(), await db.block.findMany({ orderBy: { id: "asc" } })]);
  const before = await snapshot();
  const attempts = [
    await put(vehicle, { ...car, status: "MAINTENANCE" }),
    await put(vehicle, { ...car, status: "OUT_OF_SERVICE" }),
    await put(driver, { type: "DRIVER", name: "Chauffeur 1", phone: null, active: false }),
    await close(vehicle, rideDay, rideDay),
    await close(driver, addDays(rideDay, -1), addDays(rideDay, 1)),
  ];
  for (const { status, body } of attempts) {
    expect([status, body.error?.code]).toEqual([409, "OPEN_RIDES"]);
    expect(body.error?.rides?.map((ride) => ride.ref)).toEqual(["EG-TEST-1"]);
  }
  expect(await snapshot()).toBe(before);
  expect(await read(vehicle)).toMatchObject({ active: true, status: "ACTIVE" });
});

it("kapasite bağlı işteki yolcu sayısının altına inmez; eski sürümle yazma 412 alır", async () => {
  const { call } = panel;
  const small = await put(vehicle, { ...car, passengerCapacity: 1 });
  expect([small.status, small.body.error?.code]).toEqual([409, "CAPACITY_IN_USE"]);
  const { revision } = await read(vehicle);
  expect((await put(vehicle, { ...car, passengerCapacity: 2, licensePlate: "ab-123-c" })).status).toBe(200);
  expect((await call(resource.PUT, "PUT", { as: admin.client, id: vehicle, body: car, revision })).status).toBe(412);
  const second = await call(resources.POST, "POST", { as: admin.client, body: { resource: { ...car, name: "Auto 2", licensePlate: "AB-123-C" } } });
  expect(second.body.error).toMatchObject({ code: "PLATE_IN_USE", field: "licensePlate" });
  expect((await put(driver, { ...car })).status).toBe(404);
});

it("işsiz dönem kapatılır, ikinci kapatma reddedilir ve kapatma kaldırılır", async () => {
  const { call } = panel;
  const [from, to] = [addDays(rideDay, 10), addDays(rideDay, 12)];
  const closed = await close(vehicle, from, to);
  expect(closed.status).toBe(201);
  expect((await read(vehicle)).closures).toMatchObject([{ from, to, reason: "Onderhoud" }]);
  expect((await close(vehicle, to, to)).body.error?.code).toBe("ALREADY_CLOSED");
  expect((await close(vehicle, to, from)).body.error?.code).toBe("INVALID_PERIOD");
  expect((await call(block.DELETE, "DELETE", { as: admin.client, id: closed.body.id })).status).toBe(200);
  expect((await read(vehicle)).closures).toEqual([]);
  // Onaylı işin bloğu bu uçtan kaldırılamaz.
  const confirmed = await panel.db.block.findFirstOrThrow({ where: { type: "CONFIRMED", resourceId: vehicle } });
  expect((await call(block.DELETE, "DELETE", { as: admin.client, id: confirmed.id })).status).toBe(404);
});

it("müşteri kaydı eklenir, aranır ve sürümle güncellenir; geçmişe değer yazılmaz", async () => {
  const { db, call } = panel;
  const values = { name: "Sara de Vries", email: "Sara@Example.test", phone: "+31 6 12 34 56 78", companyName: "", locale: "NL", internalNote: "Gebruikt een rollator." };
  const { body } = await call<{ id: string }>(customers.POST, "POST", { as: admin.client, body: values });
  const found = await call<{ rows: { id: string }[] }>(customers.GET, "GET", { as: admin.client });
  expect(found.body.rows.map((row) => row.id)).toContain(body.id);
  expect((await call(customer.PUT, "PUT", { as: admin.client, id: body.id, revision: 1, body: { ...values, phone: "+31687654321" } })).status).toBe(200);
  expect((await call(customer.PUT, "PUT", { as: admin.client, id: body.id, revision: 1, body: values })).status).toBe(412);
  expect((await call(customers.POST, "POST", { as: admin.client, body: { ...values, phone: "12" } })).body.error).toMatchObject({ code: "INVALID_INPUT", field: "phone" });
  const log = await db.auditLog.findFirstOrThrow({ where: { action: "customer.updated" } });
  expect(log.after).toEqual({ fields: ["phone"] });
});
