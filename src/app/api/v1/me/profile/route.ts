import { memberWrite } from "@/server/api";
import { memberActor } from "@/server/auth/member";
import { getEnv } from "@/server/env";
import { updateProfile } from "@/server/member";
import { limit } from "@/server/rate-limit";
import { requestEmailChange } from "@/server/registration";
import { getDb } from "@/server/db";
import { schemas } from "@/server/schemas";

/** Ad ve telefon hemen, yeni e-posta adresi oraya giden bağlantı açılınca değişir. */
export const PUT = memberWrite("me.profile", schemas.profile, async ({ tx, member, requestId, body }) => {
  const email = body.email.toLowerCase();
  if (email !== member.email) {
    await limit(getDb(), `email-change:${member.id}`, 5, 3600);
    await requestEmailChange(tx, getEnv().BETTER_AUTH_SECRET, member, email);
  }
  return updateProfile(tx, memberActor(member, requestId), body);
});
