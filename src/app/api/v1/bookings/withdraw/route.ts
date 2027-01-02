import { json, publicRoute } from "@/server/api";
import { viewBooking, withdrawBooking } from "@/server/bookings";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.bookingToken, async ({ request, db, body }) => {
  await limitClient(db, request, "booking-withdraw", 20, 3600);
  await withdrawBooking(db, body.token);
  return json(await viewBooking(db, body.token));
});
