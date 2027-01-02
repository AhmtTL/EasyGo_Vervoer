import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { createMailer } from "@/integrations/mail";
import { createDb } from "@/server/db";
import { createInvitation } from "@/server/invitations";
import { runOnce } from "@/worker/runner";
import { seedBaseData } from "../../prisma/seed-data.ts";
import { seedTestData } from "../../prisma/test-data.ts";
import { confirmTestRide } from "../fixtures.ts";
import { admin, databaseUrl, mailSmtpUrl, prismaCli } from "../integration/support.ts";

// Üretim derlemesini boş bir test veritabanıyla açar ve kuyruğu Mailpit'e teslim eder. 47300'deki sisteme dokunmaz.
const NAME = "e2e_easygo";
const appUrl = "http://127.0.0.1:47302";
const secret = "e2e-secret-e2e-secret-e2e-secret-e2e";
const url = databaseUrl(NAME);
const mail = { MAIL_MODE: "mailpit", SMTP_URL: mailSmtpUrl, MAIL_FROM: "EasyGo Vervoer <ritten@easygo.test>", MAIL_REPLY_TO: "info@easygo.test" } as const;

await admin(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
await admin(`CREATE DATABASE ${NAME}`);
await prismaCli(["migrate", "deploy"], url);
const db = createDb(url);
await seedBaseData(db);
await seedTestData(db);
const [vehicle, driver] = [await db.vehicle.findFirstOrThrow(), await db.driver.findFirstOrThrow()];
await confirmTestRide(db, vehicle.resourceId, driver.resourceId);
await db.$transaction((tx) => createInvitation(tx, secret, { id: null, label: "EasyGo Vervoer" }, { email: `owner-${process.env.E2E_RUN}@example.test`, role: "OWNER", locale: "NL" }));

const settings = { ...mail, APP_ENV: "test", APP_URL: appUrl, DATABASE_URL: url, BETTER_AUTH_SECRET: secret, ROUTING_MODE: "fixture", PAYMENT_MODE: "fake", PUSH_ENABLED: "false", DOCUMENT_ROOT: "storage/e2e" };
// Worker bu süreçte çalışır; web ile aynı belge klasörünü ve sahte sağlayıcıyı kullanır.
Object.assign(process.env, settings);
const web = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "47302"], {
  stdio: "inherit",
  env: process.env,
});
web.once("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => web.kill());

const context = { db, mailer: createMailer(mail), workerId: "e2e", checkRecipient: mail.MAIL_REPLY_TO, appUrl, secret };
while (true) {
  // Gerçek worker gibi: geçici veritabanı hatası turu atlatır, süreci kapatmaz.
  await runOnce(context).catch((error: { code?: string }) => console.error("worker turu başarısız:", error.code));
  await sleep(300);
}
