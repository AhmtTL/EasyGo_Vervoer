import { revisionOf, writeRoute } from "@/server/api";
import { rejectBooking } from "@/server/decisions";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "booking.reject", schemas.reject, ({ tx, actor, id, body, request }) => rejectBooking(tx, actor, id, revisionOf(request), body));
