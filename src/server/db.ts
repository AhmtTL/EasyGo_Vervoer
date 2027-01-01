import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/server/env";

export type Db = PrismaClient;

export function createDb(connectionString: string): Db {
  return new PrismaClient({
    errorFormat: "minimal",
    adapter: new PrismaPg({ connectionString, max: 10, connectionTimeoutMillis: 5_000 }),
  });
}

// Geliştirmede sıcak yenileme yeni bağlantı havuzu açmasın.
const store = globalThis as typeof globalThis & { easygoDb?: Db };
export function getDb(): Db {
  return (store.easygoDb ??= createDb(getEnv().DATABASE_URL));
}

/** Şemanın kurulu ve başlangıç ayarlarının yüklü olduğunu doğrular. */
export async function isDatabaseReady(db: Db): Promise<boolean> {
  try {
    return (await db.operationSetting.count()) > 0;
  } catch {
    return false;
  }
}
