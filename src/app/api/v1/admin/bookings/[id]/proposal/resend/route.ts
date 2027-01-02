import { writeRoute } from "@/server/api";
import { resendProposal } from "@/server/decisions";

export const POST = writeRoute("staff", "proposal.resend", null, ({ tx, actor, id }) => resendProposal(tx, actor, id));
