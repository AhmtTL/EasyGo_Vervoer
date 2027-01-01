import "../../scripts/load-env.ts";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { createMailer } from "@/integrations/mail";
import { getDb, isDatabaseReady } from "@/server/db";
import { getEnv } from "@/server/env";
import { runOnce } from "@/worker/runner";

const INTERVAL_MS = 2_000;
const STALE_MS = 60_000;

const env = getEnv();
const db = getDb();
const context = {
  db,
  mailer: createMailer(env),
  workerId: `${hostname()}-${randomUUID().slice(0, 8)}`,
  checkRecipient: env.MAIL_REPLY_TO,
  appUrl: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
};
const stop = new AbortController();
let lastSuccess = 0;

const health = createServer(async (request, response) => {
  if (request.url !== "/health") return void response.writeHead(404).end();
  const ok = Date.now() - lastSuccess < STALE_MS && (await isDatabaseReady(db));
  response.writeHead(ok ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify({ status: ok ? "ok" : "unavailable" }));
});
health.listen(env.WORKER_HEALTH_PORT, env.WORKER_HEALTH_HOST);

for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stop.abort());

console.log(`worker hazır: http://${env.WORKER_HEALTH_HOST}:${env.WORKER_HEALTH_PORT}/health`);
while (!stop.signal.aborted) {
  try {
    await runOnce(context);
    lastSuccess = Date.now();
  } catch (error) {
    // Ham hata bağlantı bilgisi içerebilir; yalnız kod yazılır.
    console.error("worker turu başarısız:", (error as { code?: string }).code ?? (error as Error).name);
  }
  await sleep(INTERVAL_MS, undefined, { signal: stop.signal }).catch(() => undefined);
}
health.close();
await db.$disconnect();
