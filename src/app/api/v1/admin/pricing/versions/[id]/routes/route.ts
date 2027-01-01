import { revisionOf, writeRoute } from "@/server/api";
import { saveRoute } from "@/server/pricing";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "pricing.route.create", schemas.route, ({ tx, actor, id, body, request }) => saveRoute(tx, actor, { versionId: id }, revisionOf(request), body), 201, 422);
