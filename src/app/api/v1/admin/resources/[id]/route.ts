import { json, revisionOf, staffRoute, writeRoute } from "@/server/api";
import { getResource, updateResource } from "@/server/resources";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ db, params }) => json(await getResource(db, params.id!)));
export const PUT = writeRoute("staff", "resource.update", schemas.resource, ({ tx, actor, id, body, request }) => updateResource(tx, actor, id, { ...body, revision: revisionOf(request) }));
