import { revisionOf, writeRoute } from "@/server/api";
import { cancelByStaff } from "@/server/cancellations";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "ride.cancel", schemas.staffCancel, ({ tx, actor, id, body, request }) => cancelByStaff(tx, actor, id, revisionOf(request), body));
