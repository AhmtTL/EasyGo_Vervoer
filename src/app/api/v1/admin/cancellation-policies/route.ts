import { json, staffRoute, writeRoute } from "@/server/api";
import { createPolicyDraft, listPolicies } from "@/server/cancellation-policy";

export const GET = staffRoute("staff", async ({ db }) => json({ versions: (await listPolicies(db)).versions }));
export const POST = writeRoute("staff", "policy.draft", null, ({ tx, actor }) => createPolicyDraft(tx, actor), 201);
