import { writeRoute } from "@/server/api";
import { completePrivacyRequest } from "@/server/member";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("owner", "privacy.complete", schemas.privacyDone, ({ tx, actor, id, body }) => completePrivacyRequest(tx, actor, id, body.note));
