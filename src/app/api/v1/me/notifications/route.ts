import { json, memberRoute } from "@/server/api";
import { markRead } from "@/server/member";

export const POST = memberRoute(async ({ db, member }) => json({ read: (await markRead(db, member.id)).count }));
