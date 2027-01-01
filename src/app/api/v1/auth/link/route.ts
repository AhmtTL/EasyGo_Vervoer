import { json, publicRoute } from "@/server/api";
import { getAuth, requestLoginLink } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.loginLink, async ({ request, db, body }) => {
  await requestLoginLink(db, getAuth(), getEnv().APP_URL, request, body.email);
  return json({ status: "sent" }, 202);
});
