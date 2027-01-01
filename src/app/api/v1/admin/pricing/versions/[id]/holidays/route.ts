import { revisionOf, writeRoute } from "@/server/api";
import { saveHolidays } from "@/server/pricing";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "pricing.holidays", schemas.holidays, ({ tx, actor, id, body, request }) => saveHolidays(tx, actor, id, revisionOf(request), body.holidays), 200, 422);
