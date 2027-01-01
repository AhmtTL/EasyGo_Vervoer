import { json, staffRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { schemas } from "@/server/schemas";

export const PUT = staffRoute("staff", async ({ request, db, staff }) => {
  const input = schemas.preferences.safeParse(await request.json().catch(() => undefined));
  if (!input.success) throw new ApiError(400, "INVALID_INPUT");
  await db.user.update({ where: { id: staff.id }, data: input.data });
  return json(input.data);
});
