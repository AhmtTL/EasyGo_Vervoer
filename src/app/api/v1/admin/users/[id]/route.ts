import { json, staffRoute } from "@/server/api";
import { getStaffUser } from "@/server/users";

export const GET = staffRoute("owner", async ({ db, params }) => json(await getStaffUser(db, params.id!)));
