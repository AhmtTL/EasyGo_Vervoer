import { json, publicWrite } from "@/server/api";
import { renewViewLink } from "@/server/bookings";
import { getEnv } from "@/server/env";
import { limit, limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Yanıt, böyle bir başvurunun olup olmadığını belli etmez. */
export const POST = publicWrite("booking.link", schemas.bookingLink, async ({ request, db, body, once }) => {
  await limitClient(db, request, "booking-link", 10, 3600);
  await limit(db, `booking-link:${body.email.toLowerCase()}`, 5, 3600);
  await once((tx) => renewViewLink(tx, getEnv().BETTER_AUTH_SECRET, body));
  return json({ status: "accepted" }, 202);
});
