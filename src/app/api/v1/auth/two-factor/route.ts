import { json, publicRoute } from "@/server/api";
import { callAuth, completeLogin, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.secondFactor, async ({ request, db, body }) => {
  const code = body.backup ? body.code : body.code.replace(/\s/g, "");
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, body.backup ? "/two-factor/verify-backup-code" : "/two-factor/verify-totp", { code });
  const { user } = await readAuth<{ user: { id: string } }>(response);
  const headers = cookiesOf(response);
  await completeLogin(db, user.id, headers);
  return json({ next: "admin" satisfies NextStep }, 200, headers);
});
