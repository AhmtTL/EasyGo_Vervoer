import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db";
import { enqueue } from "@/server/outbox";

type Tx = Prisma.TransactionClient;

/** Etkin öneriyi kapatır ve ayırdığı zamanı bırakır. Çağıran rezervasyon satırını kilitlemiş olmalıdır. */
export async function closeProposal(tx: Tx, bookingId: string, status: "SUPERSEDED" | "WITHDRAWN"): Promise<void> {
  const now = new Date();
  const active = await tx.proposal.findFirst({ where: { bookingId, status: "ACTIVE" }, select: { id: true } });
  if (!active) return;
  await tx.block.updateMany({ where: { proposalId: active.id, active: true }, data: { active: false, releasedAt: now } });
  await tx.proposal.update({ where: { id: active.id }, data: { status, decidedAt: now } });
}

/** Çalışan her yöneticiye panel görevi. */
export async function notifyStaff(tx: Tx, bookingId: string, kind: string): Promise<void> {
  const staff = await tx.user.findMany({ where: { status: "ACTIVE", role: { in: ["OWNER", "ADMIN"] } }, select: { id: true } });
  await tx.notification.createMany({ data: staff.map((user) => ({ userId: user.id, kind, bookingId })) });
}

/** Süresi dolan önerileri kapatır ve geçici blokları bırakır. Süre veritabanı saatine göredir. */
export async function expireProposals(db: Db, limit = 50): Promise<number> {
  return db.$transaction(async (tx) => {
    const due = await tx.$queryRaw<{ id: string; bookingId: string }[]>`
      SELECT p.id, p.booking_id AS "bookingId"
      FROM proposals p JOIN bookings b ON b.id = p.booking_id
      WHERE p.status = 'ACTIVE' AND p.expires_at <= now()
      ORDER BY p.expires_at LIMIT ${limit}
      FOR UPDATE OF b, p SKIP LOCKED`;
    if (due.length === 0) return 0;

    const proposalIds = due.map((row) => row.id);
    const now = new Date();
    await tx.block.updateMany({
      where: { proposalId: { in: proposalIds }, type: "HOLD", active: true },
      data: { active: false, releasedAt: now },
    });
    await tx.proposal.updateMany({ where: { id: { in: proposalIds } }, data: { status: "EXPIRED", decidedAt: now } });
    await tx.actionToken.updateMany({
      where: { proposalId: { in: proposalIds }, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });

    const bookings = { id: { in: due.map((row) => row.bookingId) }, status: "ALTERNATIVE_PROPOSED" as const };
    await tx.ride.updateMany({ where: { booking: bookings, status: "PENDING" }, data: { status: "NOT_ACCEPTED" } });
    await tx.booking.updateMany({ where: bookings, data: { status: "EXPIRED", decidedAt: now, revision: { increment: 1 } } });
    for (const { bookingId } of due) {
      await notifyStaff(tx, bookingId, "proposal.expired");
      await enqueue(tx, { eventKey: `booking-expired:${bookingId}`, type: "booking.expired", payload: { bookingId } });
    }
    return due.length;
  });
}
