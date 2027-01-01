import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedBaseData } from "../../prisma/seed-data.ts";
import { seedTestData } from "../../prisma/test-data.ts";
import type { Db } from "@/server/db";
import { expireProposals } from "@/server/expire-proposals";
import { createTestDatabase, type TestDatabase } from "./support.ts";

let test: TestDatabase;
let db: Db;
let vehicleId: string;
let driverId: string;
let staffId: string;
const at = (time: string) => new Date(`2027-03-01T${time}:00Z`);

beforeAll(async () => {
  test = await createTestDatabase();
  db = test.db;
  await seedBaseData(db);
  await seedTestData(db);
  vehicleId = (await db.vehicle.findFirstOrThrow()).resourceId;
  driverId = (await db.driver.findFirstOrThrow()).resourceId;
  staffId = (await db.user.create({ data: { name: "Test", email: "staff@example.test", role: "ADMIN" } })).id;
});
afterAll(() => test?.drop());

const close = (resourceId: string, from: string, to: string) =>
  db.block.create({ data: { resourceId, type: "CLOSED", startsAt: at(from), endsAt: at(to) } });

describe("takvim blokları", () => {
  it("çakışan aktif bloğu reddeder; bitişik, başka kaynaktaki ve pasif bloğa izin verir", async () => {
    const block = await close(vehicleId, "10:00", "11:00");
    await expect(close(vehicleId, "10:59", "12:00")).rejects.toThrow(/active_resource_overlap/);
    await close(vehicleId, "11:00", "12:00");
    await close(driverId, "10:00", "11:00");

    await db.block.update({ where: { id: block.id }, data: { active: false, releasedAt: new Date() } });
    await close(vehicleId, "10:00", "11:00");
    await expect(
      db.block.update({ where: { id: block.id }, data: { active: true, releasedAt: null } }),
    ).rejects.toThrow(/active_resource_overlap/);
  });

  it("eşzamanlı isteklerden yalnız birini kabul eder", async () => {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => close(vehicleId, "14:00", "15:00")));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });

  it("boş veya ters aralığı ve eksik HOLD bağını reddeder", async () => {
    await expect(close(vehicleId, "16:00", "16:00")).rejects.toThrow(/blocks_range_not_empty/);
    await expect(close(vehicleId, "17:00", "16:00")).rejects.toThrow();
    await expect(
      db.block.create({ data: { resourceId: vehicleId, type: "HOLD", startsAt: at("18:00"), endsAt: at("19:00") } }),
    ).rejects.toThrow(/blocks_type_links/);
  });
});

describe("kaynak ve kimlik", () => {
  it("bir kaynak hem araç hem şoför olamaz", async () => {
    await expect(db.driver.create({ data: { resourceId: vehicleId, name: "X" } })).rejects.toThrow();
    await expect(
      db.driver.create({ data: { resourceId: vehicleId, resourceType: "VEHICLE", name: "X" } }),
    ).rejects.toThrow(/drivers_resource_type/);
  });

  it("aynı kullanıcı iki şoföre bağlanamaz, hesapsız şoför eklenebilir", async () => {
    const add = async (userId: string | null) => {
      const resource = await db.resource.create({ data: { type: "DRIVER" } });
      return db.driver.create({ data: { resourceId: resource.id, name: "Chauffeur", userId } });
    };
    await add(null);
    await add(null);
    await add(staffId);
    await expect(add(staffId)).rejects.toThrow();
  });

  it("aynı e-postaya ikinci açık davet verilemez", async () => {
    const invite = (email: string) =>
      db.staffInvitation.create({
        data: { email, role: "ADMIN", tokenDigest: randomUUID(), expiresAt: new Date(Date.now() + 1e6) },
      });
    const first = await invite("nieuw@example.test");
    await expect(invite("nieuw@example.test")).rejects.toThrow(/one_open_invitation_per_email/);
    await db.staffInvitation.update({ where: { id: first.id }, data: { revokedAt: new Date() } });
    await invite("nieuw@example.test");
  });
});

describe("fiyat ve politika", () => {
  it("fiyatsız sabit rota etkinleşmez, kademe sınırı ve oran bozulamaz", async () => {
    await expect(db.fixedRoute.updateMany({ where: { priceCents: null }, data: { active: true } })).rejects.toThrow(/fixed_routes_active_price/);
    await expect(db.policyTier.updateMany({ where: { tierIndex: 2 }, data: { lowerCents: 9000 } })).rejects.toThrow(/policy_tiers_bounds/);
    await expect(db.policyVersion.updateMany({ data: { rateBps: 10001 } })).rejects.toThrow(/policy_versions_values/);
  });

  it("teklif satırı ve durak değiştirilemez, teklif iki kez tüketilemez", async () => {
    await expect(db.quoteRide.updateMany({ data: { grossCents: 1 } })).rejects.toThrow(/quote_rides/);
    await expect(db.stop.updateMany({ data: { label: "x" } })).rejects.toThrow(/stops/);
    const { id, createdAt, updatedAt, ...booking } = await db.booking.findFirstOrThrow();
    expect([id, createdAt, updatedAt]).toHaveLength(3);
    await expect(db.booking.create({ data: { ...booking, ref: "EG-TEST-X" } })).rejects.toThrow();
  });

  it("gizlilik istisnası yalnız kendi işleminde ve durakta geçerlidir", async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL easygo.privacy_erasure = 'on'`;
      await tx.stop.updateMany({ where: { seq: 2 }, data: { address: "verwijderd" } });
    });
    expect(await db.stop.count({ where: { address: "verwijderd" } })).toBe(1);
    await expect(
      db.$transaction(async (tx) => {
        await tx.$executeRaw`SET LOCAL easygo.privacy_erasure = 'on'`;
        await tx.quoteRide.updateMany({ data: { grossCents: 1 } });
      }),
    ).rejects.toThrow(/quote_rides/);
  });
});

describe("mali kayıtlar", () => {
  it("tahsilat, pay, iade ve belge bağlarını korur", async () => {
    const booking = await db.booking.findFirstOrThrow({ include: { rides: true } });
    const ride = booking.rides[0]!;
    const settle = (data: { method: "CASH" | "ONLINE"; amountCents: number; recordedById?: string }) =>
      db.settlement.create({ data: { bookingId: booking.id, receivedAt: new Date(), ...data } });

    await expect(settle({ method: "CASH", amountCents: 0, recordedById: staffId })).rejects.toThrow(/settlements_amount/);
    await expect(settle({ method: "CASH", amountCents: 100 })).rejects.toThrow(/settlements_source/);
    await expect(settle({ method: "ONLINE", amountCents: 100 })).rejects.toThrow(/settlements_source/);

    const settlement = await settle({ method: "CASH", amountCents: 6000, recordedById: staffId });
    const share = { settlementId: settlement.id, rideId: ride.id, bookingId: booking.id, amountCents: 6000 };
    const allocation = await db.allocation.create({ data: share });
    await expect(db.allocation.create({ data: share })).rejects.toThrow();
    await expect(db.allocation.update({ where: { id: allocation.id }, data: { amountCents: 1 } })).rejects.toThrow(/allocations/);
    await expect(db.settlement.delete({ where: { id: settlement.id } })).rejects.toThrow();
    await expect(db.ride.delete({ where: { id: ride.id } })).rejects.toThrow();

    const invoice = (number: string) =>
      db.document.create({
        data: {
          bookingId: booking.id, type: "INVOICE", number, sourceType: "SETTLEMENT", sourceId: settlement.id, settlementId: settlement.id,
          locale: "NL", totalCents: 6000, vatBps: 900, issuedAt: new Date(),
        },
      });
    await invoice("2027-0001");
    await expect(invoice("2027-0002")).rejects.toThrow();

    const cancellation = { rideId: ride.id, initiator: "CUSTOMER" as const, receivedAt: new Date(), decidedAt: new Date() };
    const charge = { decisionStatus: "CHARGED" as const, reviewerId: staffId, reason: "test", netLossCents: 800, allowedCents: 800 };
    await expect(db.cancellation.create({ data: { ...cancellation, ...charge, feeCents: 801 } })).rejects.toThrow(/cancellations_amounts/);
    await expect(
      db.cancellation.create({ data: { ...cancellation, ...charge, allowedCents: null, feeCents: 800 } }),
    ).rejects.toThrow(/cancellations_decision/);
    const saved = await db.cancellation.create({ data: { ...cancellation, ...charge, feeCents: 800 } });
    const refund = { allocationId: allocation.id, cancellationId: saved.id, channel: "CASH" as const, reason: "test", amountCents: 5200, evidenceNote: "kas" };
    await expect(db.refund.create({ data: { ...refund, rideId: randomUUID(), idempotencyKey: "r0" } })).rejects.toThrow();
    await db.refund.create({ data: { ...refund, rideId: ride.id, idempotencyKey: "r1" } });
    await expect(db.refund.create({ data: { ...refund, rideId: ride.id, idempotencyKey: "r1" } })).rejects.toThrow();
  });

  it("işlem geçmişi değiştirilemez ve silinemez", async () => {
    await db.auditLog.create({ data: { actorLabel: "test", action: "x", targetType: "y" } });
    await expect(db.auditLog.updateMany({ data: { action: "z" } })).rejects.toThrow(/audit_log/);
    await expect(db.auditLog.deleteMany()).rejects.toThrow(/audit_log/);
  });
});

it("rezervasyonda tek aktif öneri olur; süresi dolan öneri bloklarını bırakır", async () => {
  const booking = await db.booking.findFirstOrThrow({ include: { rides: true } });
  const propose = async (expiresAt: Date) => {
    const quote = await db.quote.create({ data: { totalCents: 100, inputDigest: "x", expiresAt: new Date(Date.now() + 1e6) } });
    return db.proposal.create({ data: { bookingId: booking.id, quoteId: quote.id, expiresAt } });
  };
  const proposal = await propose(new Date(Date.now() + 1e6));
  await expect(propose(new Date())).rejects.toThrow(/one_active_proposal_per_booking/);

  await db.booking.update({ where: { id: booking.id }, data: { status: "ALTERNATIVE_PROPOSED" } });
  for (const resourceId of [vehicleId, driverId]) {
    await db.block.create({
      data: {
        resourceId, type: "HOLD", rideId: booking.rides[0]!.id, proposalId: proposal.id,
        startsAt: at("20:00"), endsAt: at("21:00"), expiresAt: proposal.expiresAt,
      },
    });
  }
  expect(await expireProposals(db)).toBe(0);
  await expect(close(vehicleId, "20:30", "21:30")).rejects.toThrow(/active_resource_overlap/);

  await db.proposal.update({ where: { id: proposal.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  // Aynı anda çalışan iki worker işi bir kez yapar.
  const done = await Promise.all([expireProposals(db), expireProposals(db)]);
  expect(done.sort()).toEqual([0, 1]);
  expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { rides: true } }))).toMatchObject({
    status: "EXPIRED",
    rides: [{ status: "NOT_ACCEPTED" }],
  });
  await close(vehicleId, "20:30", "21:30");
});
