import { json, publicGet } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { attemptStatus } from "@/server/payments";
import { limitClient } from "@/server/rate-limit";

export const GET = publicGet(async ({ request, db, params }) => {
  await limitClient(db, request, "payment-status", 120, 60);
  if (!/^[0-9a-f-]{36}$/i.test(params.id!)) throw new ApiError(404, "NOT_FOUND");
  return json(await attemptStatus(db, params.id!));
});
