import { Client } from "pg";
import { adminUrl, databaseUrl, prismaCli, TEMPLATE } from "./support.ts";

/** Migration'ı bir kez şablon veritabanına uygular. Her test dosyası şablondan kendi kopyasını alır. */
export async function setup() {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect().catch(() => {
    throw new Error("Test PostgreSQL'i kapalı. Önce: npm run test:services");
  });
  // Yalnız bu testlerin önekini taşıyan artıklar temizlenir.
  const { rows } = await admin.query<{ datname: string }>("SELECT datname FROM pg_database WHERE datname LIKE 'egt\\_%'");
  for (const { datname } of rows) await admin.query(`DROP DATABASE "${datname}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEMPLATE}`);
  await admin.end();
  await prismaCli(["migrate", "deploy"], databaseUrl(TEMPLATE));
}
