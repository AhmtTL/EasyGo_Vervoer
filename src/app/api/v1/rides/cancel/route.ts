import { json, publicRoute } from "@/server/api";
import { readViewToken, viewBooking } from "@/server/bookings";
import { cancelRides } from "@/server/cancellations";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Misafirin kişisel bağlantısı. Bildirim saati isteğin sunucuya ulaştığı andır. */
export const POST = publicRoute(schemas.guestCancel, async ({ request, db, body }) => {
  const receivedAt = new Date();
  await limitClient(db, request, "ride-cancel", 20, 3600);
  const bookingId = await readViewToken(db, body.token);
  await db.$transaction((tx) => cancelRides(tx, bookingId, { rideIds: [...new Set(body.rideIds)], initiator: "CUSTOMER", receivedAt, reason: body.reason, free: body.free }), { maxWait: 10_000, timeout: 15_000 });
  return json(await viewBooking(db, body.token));
});
