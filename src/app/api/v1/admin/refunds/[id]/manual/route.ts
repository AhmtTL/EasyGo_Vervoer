import { writeRoute } from "@/server/api";
import { settleByHand } from "@/server/refunds";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "refund.manual", schemas.refundByHand, ({ tx, actor, id, body }) => settleByHand(tx, actor, id, body.evidenceNote));
