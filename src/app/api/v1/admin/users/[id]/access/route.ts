import { revisionOf, writeRoute } from "@/server/api";
import { schemas } from "@/server/schemas";
import { setAccess } from "@/server/users";

export const PUT = writeRoute("owner", "user.access", schemas.access, ({ tx, actor, id, body, request }) => setAccess(tx, actor, id, { ...body, revision: revisionOf(request) }));
