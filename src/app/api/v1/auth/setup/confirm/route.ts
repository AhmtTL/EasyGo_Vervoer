import { json, staffRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { callAuth, completeLogin, cookiesOf, getAuth, readAuth } from "@/server/auth/login";
import { getEnv } from "@/server/env";
import { schemas } from "@/server/schemas";
import { findStaff } from "@/server/auth/staff";
import { revokeOtherSessions } from "@/server/users";

export const POST = staffRoute("pending", async ({ request, db, staff }) => {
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
  await completeLogin(db, staff.id, headers);
  return json({ next: "admin" }, 200, headers);
});
