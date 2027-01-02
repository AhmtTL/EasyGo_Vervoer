import { revisionOf, writeRoute } from "@/server/api";
import { currentDrive } from "@/server/drive";
import { completeRide } from "@/server/rides";

export const POST = writeRoute("staff", "ride.complete", null, ({ tx, actor, id, request }) => completeRide(tx, currentDrive(), actor, id, revisionOf(request)));
