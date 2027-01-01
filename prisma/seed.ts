import "../scripts/load-env.ts";
import { createDb } from "@/server/db";
import { seedBaseData } from "./seed-data.ts";
import { seedTestData } from "./test-data.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil");

const db = createDb(url);
try {
  const applied = await seedBaseData(db);
  // Kurgu rezervasyonlar yalnız test profilinde yüklenir.
  if (process.env.APP_ENV === "test") applied.push(...(await seedTestData(db)));
  console.log(applied.length ? `Yüklenen adımlar: ${applied.join(", ")}` : "Başlangıç verisi güncel, değişiklik yok.");
} finally {
  await db.$disconnect();
}
