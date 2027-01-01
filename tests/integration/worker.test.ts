import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createMailer } from "@/integrations/mail";
import { isDatabaseReady } from "@/server/db";
import { claimNext, enqueue } from "@/server/outbox";
import { runOnce } from "@/worker/runner";
import { createTestDatabase, mailApiUrl, mailSmtpUrl, recordingMailer, type TestDatabase } from "./support.ts";

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(() => test?.drop());
beforeEach(async () => {
  await test.db.delivery.deleteMany();
  await test.db.outboxEvent.deleteMany();
});

const context = (mailer = recordingMailer() as Parameters<typeof runOnce>[0]["mailer"], recipient = "check@example.test") => ({
  db: test.db,
  mailer,
  workerId: randomUUID(),
  appUrl: "http://localhost:47300",
  secret: "test-secret-test-secret-test-secret-1",
  checkRecipient: recipient,
});
const check = (eventKey: string = randomUUID()) => enqueue(test.db, { eventKey, type: "system.mail_check" });

it("aynı olayı bir kez kuyruğa alır ve iki worker ile bir kez gönderir", async () => {
  expect(await check("tek")).toBe(true);
  expect(await check("tek")).toBe(false);
  const mailer = recordingMailer();
  await Promise.all([runOnce(context(mailer)), runOnce(context(mailer))]);
  await runOnce(context(mailer));
  expect(mailer.sent).toHaveLength(1);
  expect(await test.db.outboxEvent.findFirst()).toMatchObject({ status: "DONE", attempts: 1 });
});

it("geçici hatada bekleyip yeniden dener", async () => {
  await check();
  const mailer = recordingMailer(1);
  await runOnce(context(mailer));
  const event = await test.db.outboxEvent.findFirstOrThrow();
  expect(event).toMatchObject({ status: "PENDING", attempts: 1, lastErrorCode: "ECONNECTION" });
  expect(event.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() + 20_000);
  expect(await runOnce(context(mailer))).toBe(0);

  await test.db.outboxEvent.updateMany({ data: { nextAttemptAt: new Date(0) } });
  await runOnce(context(mailer));
  expect(mailer.sent).toHaveLength(1);
});

it("gönderim sırasında kesilen işi yeniden göndermez, incelemeye ayırır", async () => {
  await check();
  const claimed = await claimNext(test.db, "kesilen");
  await test.db.delivery.create({ data: { outboxId: claimed!.id, channel: "EMAIL", target: "check@example.test", status: "SENDING" } });
  expect(await claimNext(test.db, "diğer")).toBeUndefined();
  await test.db.outboxEvent.updateMany({ data: { lockedAt: new Date(Date.now() - 600_000) } });

  const mailer = recordingMailer();
  await runOnce(context(mailer));
  expect(mailer.sent).toHaveLength(0);
  expect(await test.db.outboxEvent.findFirst()).toMatchObject({ status: "FAILED", lastErrorCode: "DELIVERY_RESULT_UNKNOWN" });
  expect(await test.db.delivery.findFirst()).toMatchObject({ status: "UNKNOWN" });
});

it("tanınmayan olayı sonsuz denemez", async () => {
  await enqueue(test.db, { eventKey: "x", type: "onbekend" });
  await runOnce(context());
  expect(await test.db.outboxEvent.findFirst()).toMatchObject({ status: "FAILED", lastErrorCode: "NO_HANDLER" });
});

it("iletiyi gerçekten Mailpit'e teslim eder", async () => {
  const recipient = `${randomUUID()}@example.test`;
  await check();
  const mailer = createMailer({
    MAIL_MODE: "mailpit", SMTP_URL: mailSmtpUrl, MAIL_FROM: "EasyGo Vervoer <ritten@easygo.test>", MAIL_REPLY_TO: "info@easygo.test",
  });
  await runOnce(context(mailer, recipient));
  const response = await fetch(`${mailApiUrl}/search?query=${encodeURIComponent(`to:${recipient}`)}`);
  const { messages } = (await response.json()) as { messages: { Subject: string; From: { Address: string } }[] };
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({ Subject: "EasyGo Vervoer · testbericht", From: { Address: "ritten@easygo.test" } });
});

it("başlangıç verisi olmayan veritabanını hazır saymaz", async () => {
  expect(await isDatabaseReady(test.db)).toBe(false);
});
