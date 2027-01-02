import { writeRoute } from "@/server/api";
import { closeDay } from "@/server/finance";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "day.close", schemas.dayClosing, ({ tx, actor, body }) => closeDay(tx, actor, body), 201);
