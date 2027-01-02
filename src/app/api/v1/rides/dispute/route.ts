import { json, publicRoute } from "@/server/api";
import { readViewToken, viewBooking } from "@/server/bookings";
import { openDispute } from "@/server/cancellations";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.dispute, async ({ request, db, body }) => {
  await limitClient(db, request, "ride-dispute", 10, 3600);
  const bookingId = await readViewToken(db, body.token);
  await db.$transaction((tx) => openDispute(tx, bookingId, body.rideId, body.message));
  return json(await viewBooking(db, body.token), 201);
});
