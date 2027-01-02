import { writeRoute } from "@/server/api";
import { movePlace } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "place.move", schemas.order, ({ tx, actor, id, body }) => movePlace(tx, actor, id, body.direction));
