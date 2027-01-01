import { json, staffRoute } from "@/server/api";
import { callAuth, cookiesOf, getAuth, readAuth } from "@/server/auth/login";
import { getEnv } from "@/server/env";

export const POST = staffRoute("pending", async ({ request }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/sign-out", {});
  await readAuth(response);
  return json({ next: "login" }, 200, cookiesOf(response));
});
