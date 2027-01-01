import { json, staffRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { callAuth, cookiesOf, getAuth, readAuth, type NextStep } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";
import { audit } from "@/server/audit";
import { actorOf, findStaff } from "@/server/auth/staff";
import { revokeOtherSessions } from "@/server/users";

export const POST = staffRoute("staff", async ({ request, db, staff, requestId }) => {
  if (staff.twoFactorEnabled) throw new ApiError(409, "TWO_FACTOR_ACTIVE");
  const input = schemas.code.safeParse(await request.json().catch(() => undefined));
  if (!input.success) throw new ApiError(400, "INVALID_INPUT", { field: "code" });
  const response = await callAuth(getAuth(), getEnv().APP_URL, request, "/two-factor/verify-totp", input.data);
  await readAuth(response);
  const headers = cookiesOf(response);
  // İkinci adım açılınca oturum yenilenir; ikinci adımsız açılmış diğer oturumlar kapanır.
  const cookie = headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  const renewed = await findStaff(getAuth(), new Headers({ cookie }));
  if (!renewed) throw new ApiError(401, "SIGN_IN_REQUIRED");
  await revokeOtherSessions(db, staff.id, renewed.sessionToken);
  await audit(db, actorOf(staff, requestId), { action: "user.two_step_on", targetType: "user", targetId: staff.id });
  return json({ next: "security" satisfies NextStep }, 200, headers);
});
