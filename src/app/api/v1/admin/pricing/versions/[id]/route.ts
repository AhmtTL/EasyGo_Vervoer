import { revisionOf, writeRoute } from "@/server/api";
import { deleteDraft, saveDraft } from "@/server/pricing";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "pricing.save", schemas.tariff, ({ tx, actor, id, body, request }) => saveDraft(tx, actor, id, revisionOf(request), body), 200, 422);
export const DELETE = writeRoute("staff", "pricing.delete", null, ({ tx, actor, id, request }) => deleteDraft(tx, actor, id, revisionOf(request)));
