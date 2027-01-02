import { json, publicRoute } from "@/server/api";
import { getAuth, requestRegistration } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

/** Adresin kayıtlı olup olmadığı yanıttan anlaşılmaz. */
export const POST = publicRoute(schemas.register, async ({ request, db, body }) => {
  await requestRegistration(db, getAuth(), getEnv(), request, body);
  return json({ status: "sent" }, 202);
});
