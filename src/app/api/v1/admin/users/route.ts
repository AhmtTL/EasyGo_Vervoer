import { json, staffRoute } from "@/server/api";
import { listOpenInvitations, listStaff } from "@/server/users";

export const GET = staffRoute("owner", async ({ request, db }) => {
  const [users, invitations] = await Promise.all([listStaff(db, new URL(request.url).searchParams.get("q") ?? ""), listOpenInvitations(db)]);
  return json({ users, invitations });
});
