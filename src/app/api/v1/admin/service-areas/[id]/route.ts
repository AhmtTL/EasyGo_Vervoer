import { revisionOf, writeRoute } from "@/server/api";
import { saveArea } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "area.update", schemas.area, ({ tx, actor, id, body, request }) => saveArea(tx, actor, id, revisionOf(request), body), 200, 422);
