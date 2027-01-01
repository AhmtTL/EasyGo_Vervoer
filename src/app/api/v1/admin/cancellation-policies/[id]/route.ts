import { revisionOf, writeRoute } from "@/server/api";
import { deletePolicyDraft, savePolicyDraft } from "@/server/cancellation-policy";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "policy.save", schemas.policy, ({ tx, actor, id, body, request }) => savePolicyDraft(tx, actor, id, revisionOf(request), body), 200, 422);
export const DELETE = writeRoute("staff", "policy.delete", null, ({ tx, actor, id, request }) => deletePolicyDraft(tx, actor, id, revisionOf(request)));
