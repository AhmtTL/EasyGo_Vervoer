import { json, staffRoute } from "@/server/api";
import { callAuth, getAuth, readAuth } from "@/server/auth/login";
import { getEnv } from "@/server/env";

export const POST = staffRoute("pending", async ({ request }) => {
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/two-factor/enable", {});
  const { totpURI, backupCodes } = await readAuth<{ totpURI: string; backupCodes: string[] }>(response);
  return json({ uri: totpURI, secret: new URL(totpURI).searchParams.get("secret"), backupCodes });
});
