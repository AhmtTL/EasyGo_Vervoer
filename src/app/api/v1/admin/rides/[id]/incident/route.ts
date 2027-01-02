import { revisionOf, writeRoute } from "@/server/api";
import { reportIncident } from "@/server/cancellations";
import { currentDrive } from "@/server/drive";
import { completeRide } from "@/server/rides";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "ride.incident", schemas.incident, ({ tx, actor, id, body, request }) => reportIncident(tx, actor, id, revisionOf(request), body, () => completeRide(tx, currentDrive(), actor, id, revisionOf(request))), 201);
