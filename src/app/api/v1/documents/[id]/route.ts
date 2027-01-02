import { publicRoute } from "@/server/api";
import { currentStore, openDocument, pdfResponse } from "@/server/documents";
import { readPaymentToken } from "@/server/payments";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Müşteri yalnız kendi rezervasyonunun belgesini, kişisel bağlantısıyla açar. */
export const POST = publicRoute(schemas.bookingToken, async ({ request, db, params, body }) => {
  await limitClient(db, request, "document", 30, 60);
  return pdfResponse(await openDocument(db, currentStore(), params.id!, await readPaymentToken(db, body.token)));
});
