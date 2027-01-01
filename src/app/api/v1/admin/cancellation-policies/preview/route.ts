import { json, readBody, staffRoute } from "@/server/api";
import { previewPolicies } from "@/server/cancellation-policy";
import { schemas } from "@/server/schemas";

export const POST = staffRoute("staff", async ({ request, db }) => json(await previewPolicies(db, await readBody(request, schemas.policyPreview, 422))));
