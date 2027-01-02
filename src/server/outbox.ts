import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db";

const MAX_ATTEMPTS = 6;
const LOCK_MINUTES = 5;

export interface ClaimedEvent {
  id: string;
  eventKey: string;
  type: string;
  payload: unknown;
  attempts: number;
}

/** Tek kullanımlık bağlantı iş bitince kuyrukta kalmaz. */
const clearSealed = { sealedPayload: null, sealedExpiresAt: null };

/** Yeniden denenmeyecek hata; olay panelde incelenmek üzere FAILED kalır. */
export class PermanentError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** İş kararıyla aynı işlemde çağrılır. Aynı eventKey ikinci olay üretmez. */
export async function enqueue(
  tx: Prisma.TransactionClient,
  event: { eventKey: string; type: string; payload?: Prisma.InputJsonObject; /** Bu andan önce işlenmez. */ at?: Date },
): Promise<boolean> {
  const { count } = await tx.outboxEvent.createMany({
    data: [{ eventKey: event.eventKey, type: event.type, payload: event.payload ?? {}, nextAttemptAt: event.at }],
    skipDuplicates: true,
  });
  return count === 1;
}

/** Sıradaki işi kısa süreli kilitle alır. Yarıda kalan işin kilidi süre sonunda yeniden alınabilir. */
export async function claimNext(db: Db, workerId: string): Promise<ClaimedEvent | undefined> {
  const rows = await db.$queryRaw<ClaimedEvent[]>`
    UPDATE outbox SET status = 'PROCESSING', attempts = attempts + 1, locked_at = now(), locked_by = ${workerId}, updated_at = now()
    WHERE id = (
      SELECT id FROM outbox
      WHERE (status = 'PENDING' AND next_attempt_at <= now())
         OR (status = 'PROCESSING' AND locked_at < now() - make_interval(mins => ${LOCK_MINUTES}::int))
      ORDER BY next_attempt_at, created_at
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, event_key AS "eventKey", type, payload, attempts`;
  return rows[0];
}

export async function finish(db: Db, workerId: string, eventId: string): Promise<void> {
  await db.outboxEvent.updateMany({
    where: { id: eventId, status: "PROCESSING", lockedBy: workerId },
    data: { status: "DONE", processedAt: new Date(), lockedAt: null, lockedBy: null, lastErrorCode: null, ...clearSealed },
  });
}

/** Geçici hatada aralık 30 sn'den başlayarak ikiye katlanır. Kayda yalnız hata kodu yazılır. */
export async function fail(db: Db, workerId: string, event: ClaimedEvent, error: unknown): Promise<void> {
  const permanent = error instanceof PermanentError;
  const code = permanent ? error.code : ((error as { code?: string } | undefined)?.code ?? "UNEXPECTED_ERROR");
  const giveUp = permanent || event.attempts >= MAX_ATTEMPTS;
  await db.outboxEvent.updateMany({
    where: { id: event.id, status: "PROCESSING", lockedBy: workerId },
    data: {
      status: giveUp ? "FAILED" : "PENDING",
      nextAttemptAt: new Date(Date.now() + 30_000 * 2 ** (event.attempts - 1)),
      lastErrorCode: code,
      lockedAt: null,
      lockedBy: null,
      ...(giveUp && clearSealed),
    },
  });
}
