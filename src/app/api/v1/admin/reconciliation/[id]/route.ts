import { writeRoute } from "@/server/api";
import { closeDifference } from "@/server/refunds";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "reconciliation.close", schemas.resolution, ({ tx, actor, id, body }) => closeDifference(tx, actor, id, body.resolution));
