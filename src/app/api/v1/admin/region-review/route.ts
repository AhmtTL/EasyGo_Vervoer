import { revisionOf, writeRoute } from "@/server/api";
import { setRegionReview } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "operation.review", schemas.review, ({ tx, actor, body, request }) => setRegionReview(tx, actor, revisionOf(request), body.reviewOutOfRegion));
