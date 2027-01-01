import { appendFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { seedBaseData } from "../../prisma/seed-data.ts";
import { seedTestData } from "../../prisma/test-data.ts";
import { createBackup, restoreBackup } from "../../scripts/lib/backup.ts";
import { createLocalDocumentStore } from "@/integrations/documents";
import { admin, createTestDatabase, databaseUrl, prismaCli, type TestDatabase } from "./support.ts";

const target = { service: "postgres-test", user: "easygo_test" };
let source: TestDatabase;
let folder: string;
const restored = `egt_restore_${Date.now()}`;

beforeAll(async () => {
  source = await createTestDatabase();
  folder = await mkdtemp(path.join(tmpdir(), "easygo-backup-"));
  await seedBaseData(source.db);
  await seedTestData(source.db);
});
afterAll(async () => {
  await source?.drop();
  await admin(`DROP DATABASE IF EXISTS ${restored} WITH (FORCE)`);
  if (folder) await rm(folder, { recursive: true, force: true });
});

const contents = async (name: string) => {
  const tables = await admin<{ name: string }>("SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1", name);
  const sql = tables.map((t) => `SELECT '${t.name}' AS name, count(*)::int AS rows, md5(string_agg(t::text, '|' ORDER BY t::text)) AS hash FROM "${t.name}" t`);
  return admin(`${sql.join(" UNION ALL ")} ORDER BY 1`, name);
};

it("yedek ayrı veritabanına aynı veri, kısıt ve belgelerle açılır", async () => {
  const documents = path.join(folder, "documents");
  await createLocalDocumentStore(documents).put("invoices/2027-0001.pdf", Buffer.from("test"));
  const backup = await createBackup(target, source.name, documents, path.join(folder, "backups"));
  const restoredDocuments = path.join(folder, "restored");
  await restoreBackup(target, backup, restored, restoredDocuments);

  expect(await contents(restored)).toEqual(await contents(source.name));
  expect(await prismaCli(["migrate", "deploy"], databaseUrl(restored))).toContain("No pending migrations to apply");
  const [overlap] = await admin<{ n: number }>("SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'active_resource_overlap'", restored);
  expect(overlap!.n).toBe(1);
  expect((await createLocalDocumentStore(restoredDocuments).get("invoices/2027-0001.pdf")).toString()).toBe("test");

  // Var olan veritabanına yazmaz, bozuk yedeği açmaz.
  await expect(restoreBackup(target, backup, restored, path.join(folder, "other"))).rejects.toThrow(/createdb/);
  await appendFile(path.join(backup, "database.dump"), "x");
  await expect(restoreBackup(target, backup, `${restored}_b`, path.join(folder, "other"))).rejects.toThrow(/bozuk/);
});
