import { writeRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { createInvitation } from "@/server/invitations";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("owner", "invitation.create", schemas.invite, ({ tx, actor, body }) => createInvitation(tx, getEnv().BETTER_AUTH_SECRET, actor, body), 201);
