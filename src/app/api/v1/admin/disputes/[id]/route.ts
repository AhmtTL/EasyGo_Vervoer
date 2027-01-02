import { writeRoute } from "@/server/api";
import { resolveDispute } from "@/server/cancellations";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "dispute.resolve", schemas.disputeResolution, ({ tx, actor, id, body }) => resolveDispute(tx, actor, id, body));
