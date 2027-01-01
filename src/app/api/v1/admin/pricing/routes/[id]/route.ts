import { revisionOf, writeRoute } from "@/server/api";
import { saveRoute } from "@/server/pricing";
import { schemas } from "@/server/schemas";

// If-Match, rotanın bağlı olduğu tarife sürümünün revizyonudur.
export const PUT = writeRoute("staff", "pricing.route.update", schemas.route, ({ tx, actor, id, body, request }) => saveRoute(tx, actor, { routeId: id }, revisionOf(request), body), 200, 422);
