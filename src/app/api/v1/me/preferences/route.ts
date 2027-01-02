import { accountRoute, json, readBody } from "@/server/api";
import { savePreferences } from "@/server/member";
import { schemas } from "@/server/schemas";

export const PUT = accountRoute(async ({ request, db, account }) => {
  const input = await readBody(request, schemas.preferences);
  await savePreferences(db, account.id, input);
  return json(input);
});
