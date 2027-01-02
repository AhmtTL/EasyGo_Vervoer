import { writeRoute } from "@/server/api";
import { resolveIncident } from "@/server/cancellations";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "ride.incident_resolve", schemas.incidentResolution, ({ tx, actor, id, body }) => resolveIncident(tx, actor, id, body));
