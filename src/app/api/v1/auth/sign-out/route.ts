import { accountRoute, json } from "@/server/api";
import { callAuth, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";

export const POST = accountRoute(async ({ request, account }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/sign-out", {});
  await readAuth(response);
  return json({ next: (account.kind === "staff" ? "login" : "member-login") satisfies NextStep }, 200, cookiesOf(response));
});
