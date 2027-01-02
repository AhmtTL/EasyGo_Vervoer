import { writeRoute } from "@/server/api";
import { removeException } from "@/server/availability";

export const DELETE = writeRoute("staff", "exception.remove", null, ({ tx, actor, id }) => removeException(tx, actor, id));
