import { json, publicRoute } from "@/server/api";
import { callAuth, completeLogin, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

// Bağlantı yalnız düğmeyle gönderilen POST ile tüketilir; e-posta tarayıcılarının açması girişi harcamaz.
export const POST = publicRoute(schemas.loginVerify, async ({ request, db, body }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, `/magic-link/verify?token=${encodeURIComponent(body.token)}`);
  const result = await readAuth<{ twoFactorRedirect?: boolean; user?: { id: string } }>(response, "LINK_INVALID");
  const headers = cookiesOf(response);
  const next: NextStep = result.user ? "admin" : "two-factor";
  if (result.user) await completeLogin(db, result.user.id, headers);
  return json({ next }, 200, headers);
});
