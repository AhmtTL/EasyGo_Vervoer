import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runOnce } from "@/worker/runner";
import { seedBaseData } from "../../prisma/seed-data.ts";
import { seedTestData } from "../../prisma/test-data.ts";
import { totp } from "../fixtures.ts";
import { createTestDatabase, recordingMailer } from "./support.ts";

const ORIGIN = "http://localhost:47300";
const SECRET = "test-secret-test-secret-test-secret-1";

type Handler = (request: Request, context: { params: Promise<Record<string, string> | undefined> }) => Promise<Response>;
interface CallOptions {
  body?: unknown;
  as?: Client;
  id?: string;
  key?: string;
  revision?: number;
  origin?: string;
}
export interface Client {
  cookies: Map<string, string>;
  ip: string;
}
export const newClient = (): Client => ({ cookies: new Map(), ip: `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });

/** Gerçek route işleyicilerini ayrı test veritabanıyla çağırır: kaynak, yetki ve tekillik katmanı da denenir. */
export async function openPanel() {
  const test = await createTestDatabase();
  Object.assign(process.env, {
    APP_ENV: "test",
    APP_URL: ORIGIN,
    DATABASE_URL: test.url,
    BETTER_AUTH_SECRET: SECRET,
    ROUTING_MODE: "fixture",
    PAYMENT_MODE: "fake",
    MAIL_MODE: "mailpit",
    SMTP_URL: "smtp://127.0.0.1:1",
    MAIL_FROM: "EasyGo <test@example.test>",
    MAIL_REPLY_TO: "info@example.test",
    PUSH_ENABLED: "false",
    DOCUMENT_ROOT: mkdtempSync(path.join(tmpdir(), "easygo-belge-")),
  });
  const { db } = test;
  await seedBaseData(db);
  await seedTestData(db);
  const mailer = recordingMailer();

  async function call<T = Record<string, never>>(handler: unknown, method: string, options: CallOptions = {}) {
    const { body, as, id, key = randomUUID(), revision, origin = ORIGIN } = options;
    const headers = new Headers({ "content-type": "application/json", "idempotency-key": key, origin, "user-agent": "Mozilla/5.0 (Windows) Chrome/140.0", "x-forwarded-for": as?.ip ?? "10.9.9.9" });
    if (as?.cookies.size) headers.set("cookie", [...as.cookies].map((pair) => pair.join("=")).join("; "));
    if (revision !== undefined) headers.set("if-match", `"${revision}"`);
    const request = new Request(`${ORIGIN}/api/v1/test`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const response = await (handler as Handler)(request, { params: Promise.resolve(id ? { id } : undefined) });
    if (as) {
      for (const cookie of response.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
        if (!value || /max-age=0(;|$)/i.test(cookie)) as.cookies.delete(name!);
        else as.cookies.set(name!, value);
      }
    }
    return { status: response.status, headers: response.headers, body: (await response.json().catch(() => ({}))) as T & { error?: { code: string; field?: string; rides?: { ref: string }[] } } };
  }

  /** Kuyruğu işler ve alıcıya giden son iletideki bağlantının anahtarını döndürür. */
  async function tokenFor(email: string) {
    await runOnce({ db, mailer, workerId: "test", checkRecipient: email, appUrl: ORIGIN, secret: SECRET });
    return mailer.sent.findLast((message) => message.to === email)?.text.match(/#(\S+)/)?.[1];
  }

  const link = await import("@/app/api/v1/auth/link/route");
  const verify = await import("@/app/api/v1/auth/verify/route");
  const setup = await import("@/app/api/v1/auth/setup/route");
  const confirm = await import("@/app/api/v1/auth/setup/confirm/route");

  async function enableSecondStep(as: Client) {
    const started = await call<{ secret: string; backupCodes: string[] }>(setup.POST, "POST", { as });
    const done = await call(confirm.POST, "POST", { as, body: { code: totp(started.body.secret) } });
    if (done.status !== 200) throw new Error(`İkinci adım kurulamadı: ${JSON.stringify(done.body)}`);
    return started.body;
  }

  /** Kullanıcıyı açar ve e-posta bağlantısıyla içeri alır. */
  async function staff(role: "OWNER" | "ADMIN", name: string) {
    const email = `${name.toLowerCase()}@example.test`;
    const user = await db.user.create({ data: { name, email, role, emailVerified: true } });
    const client = newClient();
    await call(link.POST, "POST", { as: client, body: { email } });
    await call(verify.POST, "POST", { as: client, body: { token: await tokenFor(email) } });
    return { id: user.id, email, client };
  }

  return { test, db, mailer, call, tokenFor, staff, enableSecondStep };
}
export type Panel = Awaited<ReturnType<typeof openPanel>>;
