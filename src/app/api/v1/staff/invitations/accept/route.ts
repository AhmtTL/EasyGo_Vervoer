import { json, publicRoute } from "@/server/api";
import { callAuth, completeLogin, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.accept, async ({ request, db, body }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/staff/accept", body);
  const { userId } = await readAuth<{ userId: string }>(response, "INVITATION_INVALID");
  const headers = cookiesOf(response);
  await completeLogin(db, userId, headers);
  return json({ next: "admin" satisfies NextStep }, 201, headers);
});
