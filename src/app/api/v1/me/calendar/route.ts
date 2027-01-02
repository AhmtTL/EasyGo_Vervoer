import { json, memberRoute } from "@/server/api";
import { listMemberRides } from "@/server/member";

export const GET = memberRoute(async ({ db, member }) => json({ rides: await listMemberRides(db, member.id) }));
