import { json, publicWrite } from "@/server/api";
import { createQuoteRequest } from "@/server/quote-requests";
import { limit, limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";
import { tripLimits } from "@/server/trips";

export const POST = publicWrite("quote-request.create", schemas.quoteRequest, async ({ request, db, body, once }) => {
  await limitClient(db, request, "quote-request", 20, 3600);
  await limit(db, `quote-request:${body.email.toLowerCase()}`, 5, 3600);
  const { capacity } = await tripLimits(db);
  const id = await once((tx) => createQuoteRequest(tx, body, capacity));
  const { ref } = await db.quoteRequest.findUniqueOrThrow({ where: { id }, select: { ref: true } });
  return json({ ref }, 201);
});
