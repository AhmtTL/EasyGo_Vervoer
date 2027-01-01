import { json, staffRoute } from "@/server/api";
import { revokeOtherSessions } from "@/server/users";

/** Kullanılan cihaz dışındaki oturumları kapatır. */
export const DELETE = staffRoute("staff", async ({ db, staff }) => {
  const { count } = await revokeOtherSessions(db, staff.id, staff.sessionToken);
  return json({ closed: count });
});
