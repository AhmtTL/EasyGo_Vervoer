import { afterAll, beforeAll, expect, it } from "vitest";
import { seedBaseData } from "../../prisma/seed-data.ts";
import { seedTestData } from "../../prisma/test-data.ts";
import { admin, createTestDatabase, type TestDatabase } from "./support.ts";

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(() => test?.drop());

async function counts() {
  const tables = await admin<{ name: string }>("SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1", test.name);
  const sql = tables.map(({ name }) => `SELECT '${name}' AS name, count(*)::int AS count FROM "${name}"`).join(" UNION ALL ");
  return admin<{ name: string; count: number }>(`${sql} ORDER BY 1`, test.name);
}

it("başlangıç verisi kararlarla aynıdır, yinelenince çoğalmaz ve admin değişikliğini ezmez", async () => {
  const { db } = test;
  expect(await seedBaseData(db)).toHaveLength(10);

  const pricing = await db.pricingVersion.findFirstOrThrow({ include: { fixedRoutes: { include: { destinationArea: true } } } });
  expect(pricing).toMatchObject({ status: "PUBLISHED", perKmCents: 300, minimumCents: 1000, vatBps: 900 });
  expect(Object.entries(pricing).filter(([key, value]) => key.endsWith("Enabled") && value)).toEqual([]);
  const priced = pricing.fixedRoutes.filter((route) => route.priceCents !== null);
  expect(priced.map((route) => [route.destinationArea.code, route.priceCents, route.active])).toEqual([["baarn", 1000, true]]);
  expect(pricing.fixedRoutes.filter((route) => route.priceCents === null && !route.active)).toHaveLength(9);

  const policy = await db.policyVersion.findFirstOrThrow({ include: { tiers: { orderBy: { tierIndex: "asc" } } } });
  expect(policy).toMatchObject({ freeMinutes: 120, rateBps: 1500, enabled: true });
  expect(policy.tiers.map((tier) => [tier.lowerCents, tier.capCents])).toEqual([[0, 1500], [10000, 2000], [20000, 3000], [50000, 5000]]);

  expect([await db.vehicle.count(), await db.driver.count(), await db.user.count(), await db.booking.count()]).toEqual([1, 1, 0, 0]);

  await db.vehicle.updateMany({ data: { name: "Gewijzigd" } });
  await db.popularPlace.deleteMany({ where: { code: "yok" } });
  const before = await counts();
  // Eşzamanlı iki seed de güvenlidir.
  expect(await Promise.all([seedBaseData(db), seedBaseData(db)])).toEqual([[], []]);
  expect(await counts()).toEqual(before);
  expect((await db.vehicle.findFirstOrThrow()).name).toBe("Gewijzigd");
});

it("kurgu rezervasyon yalnız test verisiyle gelir ve çoğalmaz", async () => {
  expect(await seedTestData(test.db)).toEqual(["test-001-pending-booking"]);
  expect(await seedTestData(test.db)).toEqual([]);
  expect(await test.db.booking.count()).toBe(1);
});
