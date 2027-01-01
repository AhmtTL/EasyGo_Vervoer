import { writeRoute } from "@/server/api";
import { revokeInvitation } from "@/server/invitations";

export const POST = writeRoute("owner", "invitation.revoke", null, ({ tx, actor, id }) => revokeInvitation(tx, actor, id));
