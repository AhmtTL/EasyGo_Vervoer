import { createHmac } from "node:crypto";
import type { Db } from "@/server/db";

/** seedTestData'daki kurgu yolculuğu onaylar ve verilen araç ile şoföre bağlar. */
export async function confirmTestRide(db: Db, vehicleResourceId: string, driverResourceId: string) {
  const ride = await db.ride.findFirstOrThrow({ where: { booking: { ref: "EG-TEST-1" } } });
  const vehicle = await db.vehicle.findUniqueOrThrow({ where: { resourceId: vehicleResourceId } });
  const driver = await db.driver.findUniqueOrThrow({ where: { resourceId: driverResourceId } });
  await db.ride.update({ where: { id: ride.id }, data: { status: "CONFIRMED" } });
  await db.rideAssignment.create({ data: { rideId: ride.id, vehicleId: vehicle.id, driverId: driver.id } });
  const endsAt = new Date(ride.pickupAt.getTime() + 30 * 60_000);
  await db.block.createMany({ data: [vehicleResourceId, driverResourceId].map((resourceId) => ({ resourceId, rideId: ride.id, type: "CONFIRMED" as const, startsAt: ride.pickupAt, endsAt })) });
  return ride;
}

/** RFC 6238, base32 anahtar. Testte kimlik doğrulama uygulamasının yerini tutar. */
export function totp(secret: string, now = Date.now()): string {
  const bits = [...secret.replace(/=+$/, "")].map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest.at(-1)! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
