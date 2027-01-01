import { afterAll, beforeAll, expect, it } from "vitest";
import * as link from "@/app/api/v1/auth/link/route";
import * as setup from "@/app/api/v1/auth/setup/route";
import * as disable from "@/app/api/v1/auth/setup/disable/route";
import * as signOut from "@/app/api/v1/auth/sign-out/route";
import * as twoFactor from "@/app/api/v1/auth/two-factor/route";
import * as verify from "@/app/api/v1/auth/verify/route";
import * as customers from "@/app/api/v1/admin/customers/route";
import { totp } from "../fixtures.ts";
import { newClient, openPanel, type Panel } from "./panel.ts";

let panel: Panel;
beforeAll(async () => {
  panel = await openPanel();
});
afterAll(() => panel?.test.drop());

it("bilinmeyen, müşteri ve kapalı hesap aynı yanıtı alır; ileti ve kayıt oluşmaz", async () => {
  const { db, call, mailer, tokenFor } = panel;
  await db.user.create({ data: { name: "Klant", email: "klant@example.test" } });
  await db.user.create({ data: { name: "Dicht", email: "dicht@example.test", role: "ADMIN", status: "DISABLED", disabledAt: new Date() } });
  for (const email of ["onbekend@example.test", "klant@example.test", "dicht@example.test"]) {
    const response = await call(link.POST, "POST", { as: newClient(), body: { email } });
    expect([response.status, response.body]).toEqual([202, { status: "sent" }]);
    expect(await tokenFor(email)).toBeUndefined();
  }
  expect(mailer.sent).toHaveLength(0);
  expect(await db.user.count()).toBe(2);
});

it("iki adımlı giriş varsayılan kapalıdır; açılınca TOTP veya tek kullanımlık kurtarma kodu gerekir, kod ile kapatılır", async () => {
  const { db, call, tokenFor, staff, enableSecondStep } = panel;
  const signedIn = await staff("OWNER", "Anna");
  // İkinci adım açılmadan bağlantı yeterlidir.
  expect((await call(customers.GET, "GET", { as: signedIn.client })).status).toBe(200);
  expect((await call(disable.POST, "POST", { as: signedIn.client, body: { code: "123456" } })).body.error?.code).toBe("TWO_FACTOR_INACTIVE");
  const owner = { ...signedIn, ...(await enableSecondStep(signedIn.client)) };
  expect((await call(customers.GET, "GET", { as: owner.client })).status).toBe(200);

  const open = async () => {
    const client = newClient();
    await call(link.POST, "POST", { as: client, body: { email: owner.email } });
    const token = await tokenFor(owner.email);
    const first = await call<{ next: string }>(verify.POST, "POST", { as: client, body: { token } });
    expect([first.status, first.body]).toEqual([200, { next: "two-factor" }]);
    // Bağlantı bir kez çalışır.
    expect((await call(verify.POST, "POST", { as: newClient(), body: { token } })).body.error?.code).toBe("LINK_INVALID");
    expect((await call(customers.GET, "GET", { as: client })).status).toBe(401);
    expect((await call(setup.POST, "POST", { as: client })).status).toBe(401);
    return client;
  };

  const sessions = () => db.session.count({ where: { userId: owner.id } });
  const before = await sessions();
  const client = await open();
  expect(await sessions()).toBe(before);
  const good = totp(owner.secret);
  const wrong = String((Number(good) + 1) % 1_000_000).padStart(6, "0");
  expect((await call(twoFactor.POST, "POST", { as: client, body: { code: wrong } })).body.error?.code).toBe("CODE_INVALID");
  const done = await call(twoFactor.POST, "POST", { as: client, body: { code: totp(owner.secret) } });
  // Oturum anahtarı gövdede dönmez.
  expect([done.status, done.body]).toEqual([200, { next: "admin" }]);
  expect(done.headers.get("cache-control")).toBe("no-store");
  expect((await call(customers.GET, "GET", { as: client })).status).toBe(200);

  const code = owner.backupCodes[0]!;
  expect((await call(twoFactor.POST, "POST", { as: await open(), body: { code, backup: true } })).status).toBe(200);
  expect((await call(twoFactor.POST, "POST", { as: await open(), body: { code, backup: true } })).body.error?.code).toBe("CODE_INVALID");

  const off = (code: string) => call(disable.POST, "POST", { as: client, body: { code, backup: true } });
  expect((await off("yanlis-kod")).body.error?.code).toBe("CODE_INVALID");
  expect((await off(owner.backupCodes[1]!)).status).toBe(200);
  expect(await db.twoFactor.count({ where: { userId: owner.id } })).toBe(0);
  const again = newClient();
  await call(link.POST, "POST", { as: again, body: { email: owner.email } });
  expect((await call<{ next: string }>(verify.POST, "POST", { as: again, body: { token: await tokenFor(owner.email) } })).body).toEqual({ next: "admin" });

  const copy = { ...client, cookies: new Map(client.cookies) };
  expect((await call(signOut.POST, "POST", { as: client })).status).toBe(200);
  expect((await call(customers.GET, "GET", { as: copy })).status).toBe(401);
});

it("bağlantı kuyrukta şifreli bekler ve gönderimden sonra silinir; istek sayısı sınırlıdır", async () => {
  const { db, call, tokenFor } = panel;
  const email = "bram@example.test";
  await db.user.create({ data: { name: "Bram", email, role: "ADMIN", emailVerified: true } });
  await call(link.POST, "POST", { as: newClient(), body: { email } });
  const event = await db.outboxEvent.findFirstOrThrow({ where: { type: "auth.login_link", status: "PENDING" } });
  expect(event.sealedPayload).not.toBeNull();
  const token = await tokenFor(email);
  expect(token).toBeTruthy();
  expect(Buffer.from(event.sealedPayload!).toString("latin1")).not.toContain(token);
  expect((await db.outboxEvent.findUniqueOrThrow({ where: { id: event.id } })).sealedPayload).toBeNull();
  const statuses: number[] = [];
  for (let i = 0; i < 5; i++) statuses.push((await call(link.POST, "POST", { as: newClient(), body: { email } })).status);
  expect(statuses).toEqual([202, 202, 202, 202, 429]);
});

it("başka siteden gelen yazma isteğini reddeder", async () => {
  const response = await panel.call(link.POST, "POST", { origin: "https://evil.example", body: { email: "anna@example.test" } });
  expect([response.status, response.body.error?.code]).toEqual([403, "BAD_ORIGIN"]);
});
