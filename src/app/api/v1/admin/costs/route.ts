import { json, revisionOf, staffRoute, writeRoute } from "@/server/api";
import { currentCosts, saveCosts } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ db }) => json(await currentCosts(db)));
export const PUT = writeRoute("staff", "costs.save", schemas.costs, ({ tx, actor, body, request }) => saveCosts(tx, actor, revisionOf(request), body), 200, 422);
