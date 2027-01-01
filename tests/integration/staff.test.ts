import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as access from "@/app/api/v1/admin/users/[id]/access/route";
import * as invitations from "@/app/api/v1/admin/users/invitations/route";
import * as renew from "@/app/api/v1/admin/users/invitations/[id]/renew/route";
import * as revoke from "@/app/api/v1/admin/users/invitations/[id]/revoke/route";
import * as users from "@/app/api/v1/admin/users/route";
import * as customers from "@/app/api/v1/admin/customers/route";
import * as accept from "@/app/api/v1/staff/invitations/accept/route";
import * as preview from "@/app/api/v1/staff/invitations/preview/route";
import { listAudit } from "@/server/audit-view";
import { newClient, openPanel, type Panel } from "./panel.ts";

let panel: Panel;
let owner: Awaited<ReturnType<Panel["staff"]>>;
let admin: Awaited<ReturnType<Panel["staff"]>>;
beforeAll(async () => {
  panel = await openPanel();
  owner = await panel.staff("OWNER", "Anna");
  admin = await panel.staff("ADMIN", "Bram");
});
afterAll(() => panel?.test.drop());

const invite = (email: string, as = owner.client) => panel.call<{ id: string }>(invitations.POST, "POST", { as, body: { email, role: "ADMIN", locale: "TR" } });
const setAccess = (id: string, body: object, revision: number, as = owner.client) => panel.call(access.PUT, "PUT", { as, id, body, revision });
const revisionOf = async (id: string) => (await panel.db.user.findUniqueOrThrow({ where: { id } })).revision;

it("KU-01: Owner listeyi okur; Admin kullanıcı, davet ve rol uçlarında 403 alır", async () => {
  const { call } = panel;
  const list = await call<{ users: { email: string }[] }>(users.GET, "GET", { as: owner.client });
  expect(list.body.users.map((user) => user.email)).toEqual([owner.email, admin.email]);
  expect((await call(users.GET, "GET", { as: admin.client })).status).toBe(403);
  expect((await invite("x@example.test", admin.client)).status).toBe(403);
  expect((await setAccess(admin.id, { role: "OWNER", status: "ACTIVE" }, 1, admin.client)).status).toBe(403);
  expect((await call(users.GET, "GET")).status).toBe(401);
  expect((await panel.db.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("ADMIN");
});

it("KU-03: davet yeni kişinin adresine gider; ikinci adım bitmeden panel işlemi yapılamaz", async () => {
  const { db, call, tokenFor, mailer, enableSecondStep } = panel;
  const email = "cem@example.test";
  expect((await invite(email)).status).toBe(201);
  expect((await invite(email)).body.error?.code).toBe("INVITATION_OPEN");
  const token = await tokenFor(email);
  const mail = mailer.sent.at(-1)!;
  expect(mail.subject).toContain("davet");
  expect(mail.html).toContain(token);

  const client = newClient();
  const seen = await call<{ email: string }>(preview.POST, "POST", { body: { token } });
  expect(seen.body.email).toBe(email);
  expect(await db.user.count({ where: { email } })).toBe(0);
  expect((await call(accept.POST, "POST", { as: client, body: { token, name: "Cem" } })).status).toBe(201);
  const blocked = await call(customers.GET, "GET", { as: client });
  expect([blocked.status, blocked.body.error?.code]).toEqual([403, "TWO_FACTOR_REQUIRED"]);
  await enableSecondStep(client);
  expect((await call(customers.GET, "GET", { as: client })).status).toBe(200);
  expect(await db.user.findUniqueOrThrow({ where: { email } })).toMatchObject({ role: "ADMIN", emailVerified: true, twoFactorEnabled: true, locale: "TR" });
});

it("KU-04: kullanılmış, geri alınmış, yenilenmiş ve süresi dolmuş davet erişim vermez", async () => {
  const { db, call, tokenFor } = panel;
  const attempt = async (token: string | undefined) => (await call(accept.POST, "POST", { as: newClient(), body: { token, name: "X" } })).body.error?.code;

  const used = "used@example.test";
  await invite(used);
  const usedToken = await tokenFor(used);
  const results = await Promise.all([attempt(usedToken), attempt(usedToken)]);
  expect(results.sort()).toEqual(["INVITATION_INVALID", undefined]);
  expect(await db.user.count({ where: { email: used } })).toBe(1);

  const revoked = "revoked@example.test";
  const { body } = await invite(revoked);
  const revokedToken = await tokenFor(revoked);
  expect((await call(revoke.POST, "POST", { as: owner.client, id: body.id })).status).toBe(200);
  expect(await attempt(revokedToken)).toBe("INVITATION_INVALID");

  const renewed = "renewed@example.test";
  const first = await invite(renewed);
  const oldToken = await tokenFor(renewed);
  expect((await call(renew.POST, "POST", { as: owner.client, id: first.body.id })).status).toBe(201);
  expect(await attempt(oldToken)).toBe("INVITATION_INVALID");
  const newToken = await tokenFor(renewed);
  expect(newToken).not.toBe(oldToken);
  await db.staffInvitation.updateMany({ where: { email: renewed, revokedAt: null }, data: { createdAt: new Date(Date.now() - 7_200_000), expiresAt: new Date(Date.now() - 3_600_000) } });
  expect(await attempt(newToken)).toBe("INVITATION_INVALID");
  expect((await call(preview.POST, "POST", { body: { token: newToken } })).status).toBe(410);
  // Süresi dolan davet aynı adrese yeni davet gönderilmesini engellemez.
  expect((await invite(renewed)).status).toBe(201);
  expect(await db.user.count({ where: { email: { in: [revoked, renewed] } } })).toBe(0);
});

it("KU-05: son etkin Owner kaldırılamaz; iki eşzamanlı istek de işletmeyi sahipsiz bırakmaz", async () => {
  const { db, staff } = panel;
  const alone = await setAccess(owner.id, { role: "ADMIN", status: "ACTIVE" }, await revisionOf(owner.id));
  expect([alone.status, alone.body.error?.code]).toEqual([409, "LAST_OWNER"]);

  const second = await staff("OWNER", "Deniz");
  const [a, b] = [await revisionOf(owner.id), await revisionOf(second.id)];
  const results = await Promise.all([
    setAccess(second.id, { role: "OWNER", status: "DISABLED" }, b, owner.client),
    setAccess(owner.id, { role: "OWNER", status: "DISABLED" }, a, second.client),
  ]);
  expect(results.filter((result) => result.status === 200)).toHaveLength(1);
  const active = await db.user.findMany({ where: { role: "OWNER", status: "ACTIVE" } });
  expect(active).toHaveLength(1);
  // Sonraki testler ayakta kalan Owner ile devam eder.
  if (active[0]!.id === second.id) owner = second;
});

it("KU-06: kapatılan hesabın eski oturumu çalışmaz; değişiklik geçmişte görünür", async () => {
  const { db, call } = panel;
  const revision = await revisionOf(admin.id);
  expect((await setAccess(admin.id, { role: "ADMIN", status: "DISABLED" }, revision + 5)).status).toBe(412);
  expect((await setAccess(admin.id, { role: "ADMIN", status: "DISABLED", reason: "Uit dienst" }, revision)).status).toBe(200);
  expect((await call(customers.GET, "GET", { as: admin.client })).status).toBe(401);
  const { rows } = await listAudit(db, { group: "rights", search: "Bram" });
  expect(rows[0]).toMatchObject({ action: "user.disabled", target: "Bram", reason: "Uit dienst", changes: [{ key: "status", before: "ACTIVE", after: "DISABLED" }] });
  const log = JSON.stringify(await db.auditLog.findMany());
  expect(log).not.toContain(owner.secret);
  expect(log).not.toContain("@example.test");
});

it("aynı anahtar bir kez işler; aynı anahtarla farklı içerik 409 alır", async () => {
  const { db, call } = panel;
  const key = randomUUID();
  const send = (email: string) => call<{ id: string }>(invitations.POST, "POST", { as: owner.client, key, body: { email, role: "ADMIN", locale: "NL" } });
  const [first, second] = await Promise.all([send("een@example.test"), send("een@example.test")]);
  expect(first.body.id).toBe(second.body.id);
  expect(await db.staffInvitation.count({ where: { email: "een@example.test" } })).toBe(1);
  expect((await send("twee@example.test")).body.error?.code).toBe("IDEMPOTENCY_MISMATCH");
});

it("KU-08: şoför hesabı bağlama ucu ilk sürümde yoktur ve DRIVER rolü atanamaz", async () => {
  expect(existsSync("src/app/api/v1/admin/users/[id]/driver")).toBe(false);
  expect((await setAccess(admin.id, { role: "DRIVER", status: "ACTIVE" }, await revisionOf(admin.id))).status).toBe(400);
});
