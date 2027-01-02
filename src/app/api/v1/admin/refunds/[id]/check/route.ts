import { currentCheckout } from "@/integrations/checkout";
import { json, staffRoute } from "@/server/api";
import { getRefund } from "@/server/cancellations";
import { advanceRefund } from "@/server/refunds";

/** Önce sağlayıcıya sorar; kayıtlı iade varken ikinci iade göndermez. */
export const POST = staffRoute("staff", async ({ db, params }) => {
  await getRefund(db, params.id!);
  await advanceRefund(db, currentCheckout(), params.id!);
  return json({ id: params.id, status: (await getRefund(db, params.id!)).status });
});
