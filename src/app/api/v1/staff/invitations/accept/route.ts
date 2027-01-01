import { json, publicRoute } from "@/server/api";
import { callAuth, cookiesOf, getAuth, readAuth } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.accept, async ({ request, body }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/staff/accept", body);
  await readAuth(response, "INVITATION_INVALID");
  return json({ next: "setup" }, 201, cookiesOf(response));
});
