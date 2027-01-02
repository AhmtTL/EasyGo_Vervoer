import { revisionOf, writeRoute } from "@/server/api";
import { decideCancellation } from "@/server/cancellations";
import { schemas } from "@/server/schemas";

/** Net zarar istekten değil, kaydedilen kanıttan okunur. */
export const POST = writeRoute("staff", "cancellation.decide", schemas.decision, ({ tx, actor, id, body, request }) => decideCancellation(tx, actor, id, revisionOf(request), body));
