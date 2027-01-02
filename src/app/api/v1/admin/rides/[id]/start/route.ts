import { revisionOf, writeRoute } from "@/server/api";
import { startRide } from "@/server/rides";

export const POST = writeRoute("staff", "ride.start", null, ({ tx, actor, id, request }) => startRide(tx, actor, id, revisionOf(request)));
