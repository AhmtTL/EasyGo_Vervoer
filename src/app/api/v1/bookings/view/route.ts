import { json, publicRoute } from "@/server/api";
import { viewBooking } from "@/server/bookings";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

// Anahtar adrese yazılmasın diye POST'tur; hiçbir şeyi değiştirmez ve bağlantıyı tüketmez (EC-29).
export const POST = publicRoute(schemas.bookingToken, async ({ request, db, body }) => {
  await limitClient(db, request, "booking-view", 60, 60);
  return json(await viewBooking(db, body.token));
});
