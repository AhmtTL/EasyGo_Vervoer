import { json, staffRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { audit } from "@/server/audit";
import { callAuth, cookiesOf, getAuth, readAuth } from "@/server/auth/login";
import { actorOf } from "@/server/auth/staff";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";

// Açık kalmış bir oturum tek başına ikinci adımı kapatamaz; kod veya kurtarma kodu gerekir.
export const POST = staffRoute("staff", async ({ request, db, staff, requestId }) => {
  if (!staff.twoFactorEnabled) throw new ApiError(409, "TWO_FACTOR_INACTIVE");
  const input = schemas.secondFactor.safeParse(await request.json().catch(() => undefined));
  if (!input.success) throw new ApiError(400, "INVALID_INPUT", { field: "code" });
  const { code, backup } = input.data;
  const call = (path: string, body: object) => callAuth(getAuth(), getEnv().APP_URL, request, path, body);
  await readAuth(await call(backup ? "/two-factor/verify-backup-code" : "/two-factor/verify-totp", { code: backup ? code : code.replace(/\s/g, "") }));
  const response = await call("/two-factor/disable", {});
  await readAuth(response);
  await audit(db, actorOf(staff, requestId), { action: "user.two_step_off", targetType: "user", targetId: staff.id });
  return json({ ok: true }, 200, cookiesOf(response));
});
