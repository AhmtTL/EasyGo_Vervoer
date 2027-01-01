import { revisionOf, writeRoute } from "@/server/api";
import { publishPolicy } from "@/server/cancellation-policy";

export const POST = writeRoute("owner", "policy.publish", null, ({ tx, actor, id, request }) => publishPolicy(tx, actor, id, revisionOf(request)));
