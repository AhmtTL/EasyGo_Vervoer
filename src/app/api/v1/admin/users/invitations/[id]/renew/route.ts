import { writeRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { renewInvitation } from "@/server/invitations";

export const POST = writeRoute("owner", "invitation.renew", null, ({ tx, actor, id }) => renewInvitation(tx, getEnv().BETTER_AUTH_SECRET, actor, id), 201);
