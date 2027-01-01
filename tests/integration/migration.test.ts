import { readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { admin, createTestDatabase, prismaCli, type TestDatabase } from "./support.ts";

let first: TestDatabase;
let second: TestDatabase;

/** Sütunlar, kısıtlar, indeksler, tetikleyiciler ve enum değerleri. */
const catalog = (name: string) =>
  admin(
    `SELECT 'column' AS kind, table_name || '.' || column_name AS name,
            concat_ws('|', udt_name, is_nullable, column_default, generation_expression, datetime_precision) AS definition
       FROM information_schema.columns WHERE table_schema = 'public'
     UNION ALL SELECT 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
       FROM pg_constraint WHERE connamespace = 'public'::regnamespace
     UNION ALL SELECT 'index', indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'
     UNION ALL SELECT 'trigger', tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal
     UNION ALL SELECT 'enum', enumtypid::regtype || '.' || enumsortorder, enumlabel FROM pg_enum
     ORDER BY 1, 2`,
    name,
  );

beforeAll(async () => {
  [first, second] = await Promise.all([createTestDatabase(null), createTestDatabase(null)]);
  await Promise.all([first, second].map(({ url }) => prismaCli(["migrate", "deploy"], url)));
});
afterAll(() => Promise.all([first?.drop(), second?.drop()]));

it("depoda tek başlangıç migration'ı vardır", () => {
  expect(readdirSync("prisma/migrations").filter((name) => name !== "migration_lock.toml")).toEqual(["20270101000000_init"]);
});

it("iki boş veritabanı aynı şemaya ulaşır", async () => {
  const [a, b] = await Promise.all([catalog(first.name), catalog(second.name)]);
  expect(a.length).toBeGreaterThan(500);
  expect(b).toEqual(a);
});

it("tekrar deploy bekleyen değişiklik bulmaz ve şema modelden sapmaz", async () => {
  expect(await prismaCli(["migrate", "deploy"], first.url)).toContain("No pending migrations to apply");
  // --exit-code fark varsa 2 ile çıkar ve çağrı hata verir.
  const diff = ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"];
  expect(await prismaCli(diff, first.url)).toContain("No difference detected");
});

it("mali kayıtlarda zincirleme silme yoktur", async () => {
  const rows = await admin<{ name: string }>(
    `SELECT conrelid::regclass::text AS name FROM pg_constraint
      WHERE contype = 'f' AND confdeltype <> 'r' AND connamespace = 'public'::regnamespace ORDER BY 1`,
    first.name,
  );
  expect(rows.map((row) => row.name)).toEqual(["accounts", "sessions", "two_factors"]);
});
