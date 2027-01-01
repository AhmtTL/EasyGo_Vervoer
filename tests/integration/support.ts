import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { Client } from "pg";
import type { Mailer, MailMessage } from "@/integrations/mail";
import { createDb, type Db } from "@/server/db";

const run = promisify(execFile);

export const TEMPLATE = "egt_template";
export const adminUrl = process.env.TEST_DATABASE_URL ?? "postgresql://easygo_test:easygo_test@127.0.0.1:47433/postgres";
export const mailSmtpUrl = "smtp://127.0.0.1:47025";
export const mailApiUrl = "http://127.0.0.1:47825/api/v1";

export function databaseUrl(name: string): string {
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

export async function prismaCli(args: string[], url: string): Promise<string> {
  const { stdout } = await run(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
    env: { ...process.env, DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
  });
  return stdout;
}

export async function admin<T extends object>(sql: string, name = "postgres"): Promise<T[]> {
  const client = new Client({ connectionString: databaseUrl(name) });
  await client.connect();
  try {
    return (await client.query<T>(sql)).rows;
  } finally {
    await client.end();
  }
}

export interface TestDatabase {
  name: string;
  url: string;
  db: Db;
  drop(): Promise<void>;
}

export async function createTestDatabase(template: string | null = TEMPLATE): Promise<TestDatabase> {
  const name = `egt_${randomUUID().replaceAll("-", "")}`;
  await admin(`CREATE DATABASE ${name} TEMPLATE ${template ?? "template0"}`);
  const url = databaseUrl(name);
  const db = createDb(url);
  return {
    name,
    url,
    db,
    async drop() {
      await db.$disconnect();
      await admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    },
  };
}

export function recordingMailer(failures = 0): Mailer & { sent: MailMessage[] } {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      if (failures-- > 0) throw Object.assign(new Error("geçici"), { code: "ECONNECTION" });
      sent.push(message);
      return { messageId: `<${sent.length}@test>` };
    },
  };
}
