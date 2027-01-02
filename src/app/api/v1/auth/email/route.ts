import { json, publicRoute } from "@/server/api";
import { confirmEmailChange } from "@/server/registration";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.loginVerify, async ({ db, body }) => {
  await confirmEmailChange(db, body.token);
  return json({ ok: true });
});
