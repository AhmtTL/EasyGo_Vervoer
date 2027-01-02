import { json, publicWrite } from "@/server/api";
import { getAuth } from "@/server/auth/login";
import { findMember } from "@/server/auth/member";
import { bookingReceipt, createBooking } from "@/server/bookings";
import { getEnv } from "@/server/env";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Tutar istemciden alınmaz; tanınmayan alan taşıyan istek reddedilir (EC-05). */
export const POST = publicWrite("booking.create", schemas.booking, async ({ request, db, body, once }) => {
  await limitClient(db, request, "booking", 20, 3600);
  const secret = getEnv().BETTER_AUTH_SECRET;
  const member = await findMember(getAuth(), request.headers);
  const tokenId = await once((tx) => createBooking(tx, secret, body, member?.id));
  return json(await bookingReceipt(db, secret, tokenId), 201);
});
