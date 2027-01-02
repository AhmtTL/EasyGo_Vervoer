import { currentCheckout } from "@/integrations/checkout";
import { getDb } from "@/server/db";
import { receiveNotification } from "@/server/payments";

/** Gövde yalnız ödeme kimliğidir; durum sağlayıcıdan okunur. 5xx yanıtında Mollie bildirimi yineler. */
export async function POST(request: Request) {
  const id = new URLSearchParams((await request.text()).slice(0, 1000)).get("id") ?? "";
  if (/^tr_[A-Za-z0-9]{4,64}$/.test(id)) {
    try {
      await receiveNotification(getDb(), currentCheckout(), id);
    } catch (error) {
      console.error("ödeme bildirimi işlenemedi:", (error as { code?: string }).code ?? (error as Error).name);
      return new Response(null, { status: 503 });
    }
  }
  return new Response(null, { status: 200 });
}
