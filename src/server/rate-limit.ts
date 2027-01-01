import { randomUUID } from "node:crypto";
import { ApiError } from "@/server/api-error";
import { sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";

/** Sabit pencereli sayaç. Birden çok web sürecinde de ortaktır. */
export async function limit(db: Db, key: string, max: number, windowSeconds: number): Promise<void> {
  const now = Date.now();
  const start = now - windowSeconds * 1000;
  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (id, key, count, last_request) VALUES (${randomUUID()}::uuid, ${`app:${key}`}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.last_request < ${start} THEN 1 ELSE rate_limits.count + 1 END,
      last_request = CASE WHEN rate_limits.last_request < ${start} THEN ${now} ELSE rate_limits.last_request END
    RETURNING count`;
  if (row!.count > max) throw new ApiError(429, "RATE_LIMITED");
}

/** İstemci başına sınır. Son adresi kendi ters vekilimiz ekler; öncekileri istemci uydurabilir. Ham adres saklanmaz. */
export const limitClient = (db: Db, request: Request, name: string, max: number, windowSeconds: number) =>
  limit(db, `${name}:${sha256(request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "direct").slice(0, 32)}`, max, windowSeconds);
