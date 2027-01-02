import { writeRoute } from "@/server/api";
import { saveDayHours } from "@/server/availability";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "hours.save", schemas.dayHours, ({ tx, actor, body }) => saveDayHours(tx, actor, body));
