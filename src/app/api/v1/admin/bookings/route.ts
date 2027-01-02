import { writeRoute } from "@/server/api";
import { currentDrive } from "@/server/drive";
import { createManualBooking } from "@/server/requests";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "booking.manual", schemas.manualBooking, ({ tx, actor, body }) => createManualBooking(tx, currentDrive(), actor, body), 201);
