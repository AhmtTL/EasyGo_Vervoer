import type { Db } from "@/server/db";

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
    return due.length;
  });
}
