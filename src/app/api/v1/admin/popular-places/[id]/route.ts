import { revisionOf, writeRoute } from "@/server/api";
import { savePlace } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "place.update", schemas.place, ({ tx, actor, id, body, request }) => savePlace(tx, actor, id, revisionOf(request), body), 200, 422);
