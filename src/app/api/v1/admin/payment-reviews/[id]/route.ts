import { writeRoute } from "@/server/api";
import { resolveReview } from "@/server/payments";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "payment.review", schemas.resolution, ({ tx, actor, id, body }) => resolveReview(tx, actor, id, body.resolution));
