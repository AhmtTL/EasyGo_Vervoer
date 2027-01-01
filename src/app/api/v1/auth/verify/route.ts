import { json, publicRoute } from "@/server/api";
import { callAuth, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

// Bağlantı yalnız düğmeyle gönderilen POST ile tüketilir; e-posta tarayıcılarının açması girişi harcamaz.
export const POST = publicRoute(schemas.loginVerify, async ({ request, body }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, `/magic-link/verify?token=${encodeURIComponent(body.token)}`);
  const result = await readAuth<{ twoFactorRedirect?: boolean }>(response, "LINK_INVALID");
  const next: NextStep = result.twoFactorRedirect ? "two-factor" : "setup";
  return json({ next }, 200, cookiesOf(response));
});
