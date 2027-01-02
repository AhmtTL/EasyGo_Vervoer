import { currentCheckout } from "@/integrations/checkout";
import { json, publicRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { startPayment } from "@/server/payments";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Tutar istekten okunmaz; açık borcu sunucu hesaplar. */
export const POST = publicRoute(schemas.bookingToken, async ({ request, db, body }) => {
  await limitClient(db, request, "payment-start", 20, 600);
  const { APP_URL, WEBHOOK_BASE_URL } = getEnv();
  const app = new URL(APP_URL).origin;
  return json({ url: await startPayment(db, currentCheckout(), { app, webhook: WEBHOOK_BASE_URL?.replace(/\/$/, "") ?? app }, body.token) });
});
