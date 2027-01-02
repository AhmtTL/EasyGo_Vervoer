import { json, memberRoute, readBody } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { getEnv } from "@/server/env";
import { removePush, savePush } from "@/server/member";
import { schemas } from "@/server/schemas";

export const POST = memberRoute(async ({ request, db, member }) => {
  if (!getEnv().PUSH_ENABLED) throw new ApiError(409, "PUSH_OFF");
  const { endpoint, keys } = await readBody(request, schemas.push);
  await savePush(db, member.id, { endpoint, ...keys, userAgent: request.headers.get("user-agent") });
  return json({ ok: true }, 201);
});

export const DELETE = memberRoute(async ({ request, db, member }) => {
  await removePush(db, member.id, (await readBody(request, schemas.pushOff)).endpoint);
  return json({ ok: true });
});
