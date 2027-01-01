import { revisionOf, writeRoute } from "@/server/api";
import { publishDraft } from "@/server/pricing";

export const POST = writeRoute("owner", "pricing.publish", null, ({ tx, actor, id, request }) => publishDraft(tx, actor, id, revisionOf(request)));
