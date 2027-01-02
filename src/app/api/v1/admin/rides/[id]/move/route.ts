import { revisionOf, writeRoute } from "@/server/api";
import { moveRide } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "ride.move", schemas.move, ({ tx, actor, id, body, request }) => moveRide(tx, currentDrive(), actor, id, revisionOf(request), body));
