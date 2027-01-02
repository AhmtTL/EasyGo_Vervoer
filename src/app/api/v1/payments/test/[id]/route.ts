import { fakeCheckout } from "@/integrations/checkout";
import { json, publicRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { receiveNotification } from "@/server/payments";
import { schemas } from "@/server/schemas";

/** Yalnız sahte sağlayıcıda vardır. PENDING bildirim göndermez; gecikmiş sonucu dener. */
export const POST = publicRoute(
  schemas.fakePayment,
  async ({ db, params, body: { outcome } }) => {
    const fake = fakeCheckout();
    const payment = await fake?.details(params.id!);
    if (!fake || !payment) throw new ApiError(404, "NOT_FOUND");
    if (payment.status === "OPEN") await fake.settle(payment.id, { status: outcome });
    if (outcome !== "PENDING") await receiveNotification(db, fake, payment.id);
    return json({ url: payment.redirectUrl });
  },
  /^tr_fake[a-f0-9]{24}$/,
);
