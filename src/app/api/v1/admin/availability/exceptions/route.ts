import { writeRoute } from "@/server/api";
import { addException } from "@/server/availability";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "exception.add", schemas.exception, ({ tx, actor, body }) => addException(tx, actor, body), 201);
