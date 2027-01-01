import type { Db } from "@/server/db";
import { runSteps } from "./seed-data.ts";

const HOUR = 3_600_000;

/** Tamamen kurgu kişi ve adresler. Yalnız APP_ENV=test seed'i ve otomatik testler kullanır. */
export const seedTestData = (db: Db) =>
  runSteps(db, [
    [
      "test-001-pending-booking",
      async (tx) => {
        const pricing = await tx.pricingVersion.findUniqueOrThrow({ where: { number: 1 } });
        const policy = await tx.policyVersion.findUniqueOrThrow({ where: { number: 1 } });
        const now = Date.now();
        const pickupAt = new Date(now + 48 * HOUR);
        const quote = await tx.quote.create({
          data: {
            totalCents: 6000,
            inputDigest: "test-fixture",
            createdAt: new Date(now),
            expiresAt: new Date(now + HOUR / 4),
            consumedAt: new Date(now + 1000),
            rides: {
              create: {
                seq: 1,
                pickupAt,
                passengers: 2,
                metres: 20_000,
                seconds: 1_800,
                pricingSource: "DISTANCE",
                pricingVersionId: pricing.id,
                breakdown: { distanceCents: 6000 },
                vatBps: 900,
                grossCents: 6000,
                policyVersionId: policy.id,
                tierIndex: 1,
                policyEnabled: true,
                freeMinutes: 120,
                rateBps: 1500,
                capCents: 1500,
                freeUntil: new Date(pickupAt.getTime() - 2 * HOUR),
                visibleLimitCents: 900,
                stops: {
                  create: [
                    { seq: 1, source: "FIXTURE", sourceRef: "loc_a", label: "Voorbeeldstraat 1", address: "Voorbeeldstraat 1, Baarn", latitude: 52.21, longitude: 5.29 },
                    { seq: 2, source: "FIXTURE", sourceRef: "loc_b", label: "Testlaan 2", address: "Testlaan 2, Utrecht", latitude: 52.09, longitude: 5.12 },
                  ],
                },
              },
            },
          },
          include: { rides: true },
        });
        const customer = await tx.customer.create({
          data: { name: "Test Reiziger", email: "reiziger@example.test", phone: "+31000000000" },
        });
        await tx.booking.create({
          data: {
            ref: "EG-TEST-1",
            customerId: customer.id,
            initialQuoteId: quote.id,
            acceptedQuoteId: quote.id,
            contactName: customer.name,
            contactEmail: customer.email,
            contactPhone: customer.phone,
            locale: "NL",
            termsVersion: "test",
            acceptedAt: new Date(now),
            paymentChoice: "ONLINE",
            rides: { create: { seq: 1, acceptedQuoteRideId: quote.rides[0]!.id, pickupAt } },
          },
        });
      },
    ],
  ]);
