import { writeRoute } from "@/server/api";
import { addEvidence } from "@/server/cancellations";
import { currentStore } from "@/server/documents";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "cancellation.evidence", schemas.evidence, ({ tx, actor, id, body }) => addEvidence(tx, currentStore(), actor, id, body), 201);
