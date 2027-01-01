import { afterAll, beforeAll, expect, it } from "vitest";
import { createAuth } from "@/server/auth";
import { createTestDatabase, recordingMailer, type TestDatabase } from "./support.ts";

let test: TestDatabase;
const mailer = recordingMailer();
const base = "http://localhost:47300";
const post = (email: string) =>
  new Request(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email }),
  });

beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(() => test?.drop());

it("Better Auth tek migration'daki tablolarla çalışır, kayıt açmaz ve kapalı hesabı almaz", async () => {
  const { db } = test;
  const auth = createAuth({ db, mailer, baseURL: base, secret: "test-secret-test-secret-test-secret-1" });
  const user = await db.user.create({ data: { name: "Test", email: "owner@example.test", role: "OWNER" } });
  const open = async () => {
    expect((await auth.handler(post(user.email))).status).toBe(200);
    const url = mailer.sent.at(-1)!.text.match(/https?:\S+/)![0];
    return auth.handler(new Request(url));
  };

  const response = await open();
  const cookie = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  expect(session?.user).toMatchObject({ id: user.id, role: "OWNER", twoFactorEnabled: false });
  const verifications = await db.verification.findMany();
  for (const { identifier } of verifications) expect(mailer.sent[0]!.text).not.toContain(identifier);

  // Bilinmeyen e-posta kullanıcı üretmez.
  await auth.handler(post("onbekend@example.test"));
  const unknown = mailer.sent.at(-1)!;
  if (unknown.to === "onbekend@example.test") await auth.handler(new Request(unknown.text.match(/https?:\S+/)![0]));
  expect(await db.user.count()).toBe(1);

  await db.session.deleteMany();
  await db.user.update({ where: { id: user.id }, data: { status: "DISABLED", disabledAt: new Date() } });
  await open();
  expect(await db.session.count()).toBe(0);
});
