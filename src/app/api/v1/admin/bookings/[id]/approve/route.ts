import { revisionOf, writeRoute } from "@/server/api";
import { approveBooking } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "booking.approve", schemas.approve, ({ tx, actor, id, body, request }) => approveBooking(tx, currentDrive(), actor, id, revisionOf(request), body.assignments));
