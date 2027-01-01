import "./load-env.ts";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { getDb } from "@/server/db";
import { enqueue } from "@/server/outbox";

// Kuyruğa deneme iletisi bırakır ve çalışan worker'ın teslim etmesini bekler.
const db = getDb();
const eventKey = `system.mail_check:${randomUUID()}`;
await enqueue(db, { eventKey, type: "system.mail_check" });

let status = "PENDING";
for (let i = 0; i < 30 && status !== "DONE" && status !== "FAILED"; i++) {
  await sleep(500);
  ({ status } = await db.outboxEvent.findUniqueOrThrow({ where: { eventKey }, select: { status: true } }));
}
await db.$disconnect();
if (status !== "DONE") {
  console.error(`İleti teslim edilmedi (${status}). Worker çalışıyor mu?`);
  process.exit(1);
}
console.log("İleti teslim edildi: http://localhost:47825");
