import { json, publicRoute } from "@/server/api";
import { viewPayment } from "@/server/payments";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

// Anahtar adrese yazılmasın diye POST'tur; ödeme başlatmaz (EC-29).
export const POST = publicRoute(schemas.bookingToken, async ({ request, db, body }) => {
  await limitClient(db, request, "payment-view", 60, 60);
  return json(await viewPayment(db, body.token));
});
