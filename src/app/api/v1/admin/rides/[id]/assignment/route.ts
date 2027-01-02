import { revisionOf, writeRoute } from "@/server/api";
import { reassignRide } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "ride.reassign", schemas.assignment, ({ tx, actor, id, body, request }) => reassignRide(tx, currentDrive(), actor, id, revisionOf(request), body));
