import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/server/api-error";
import { sha256 } from "@/server/crypto";
import type { Db } from "@/server/db";

export interface WriteRequest {
  actorKey: string;
  action: string;
  key: string;
  body: unknown;
}

/**
 * İşi ve tekillik anahtarını aynı işlemde yazar. Aynı istek yinelenirse iş tekrar çalışmaz, ilk kaydın kimliği döner.
 * Eşzamanlı ikinci istek ilkinin bitmesini bekler; ilk istek hata verirse anahtar da geri alınır.
 */
export async function writeOnce(db: Db, request: WriteRequest, run: (tx: Prisma.TransactionClient) => Promise<string>): Promise<{ id: string; replayed: boolean }> {
  const requestDigest = sha256(JSON.stringify(request.body ?? null));
  const unique = { actor: request.actorKey, action: request.action, key: request.key };
  return db.$transaction(
    async (tx) => {
      await tx.idempotencyKey.deleteMany({ where: { ...unique, expiresAt: { lt: new Date() } } });
      const { count } = await tx.idempotencyKey.createMany({
        data: [{ ...unique, requestDigest, expiresAt: new Date(Date.now() + 24 * 3_600_000) }],
        skipDuplicates: true,
      });
      if (count === 0) {
        const existing = await tx.idempotencyKey.findUniqueOrThrow({ where: { actor_action_key: unique } });
        if (existing.requestDigest !== requestDigest || !existing.resultId) throw new ApiError(409, "IDEMPOTENCY_MISMATCH");
        return { id: existing.resultId, replayed: true };
      }
      const id = await run(tx);
      await tx.idempotencyKey.update({ where: { actor_action_key: unique }, data: { resultId: id } });
      return { id, replayed: false };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
}
