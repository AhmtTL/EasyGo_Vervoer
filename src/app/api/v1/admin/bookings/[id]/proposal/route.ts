import { revisionOf, writeRoute } from "@/server/api";
import { proposeAlternative, withdrawProposal } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "proposal.send", schemas.proposal, ({ tx, actor, staff, id, body, request }) => proposeAlternative(tx, currentDrive(), actor, staff.role === "OWNER", id, revisionOf(request), body), 201);
export const DELETE = writeRoute("staff", "proposal.withdraw", null, ({ tx, actor, id, request }) => withdrawProposal(tx, actor, id, revisionOf(request)));
