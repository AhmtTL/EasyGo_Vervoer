import { json, memberRoute } from "@/server/api";
import { callAuth, cookiesOf, getAuth } from "@/server/auth/login";
import { memberActor } from "@/server/auth/member";
import { getEnv } from "@/server/env";
import { deleteAccount } from "@/server/member";

export const DELETE = memberRoute(async ({ request, db, member, requestId }) => {
  await db.$transaction((tx) => deleteAccount(tx, memberActor(member, requestId), member));
  // Oturum kaydı silindi; bu çağrı yalnız çerezi temizler.
  return json({ ok: true }, 200, cookiesOf(await callAuth(getAuth(), getEnv().APP_URL, request, "/sign-out", {})));
});
