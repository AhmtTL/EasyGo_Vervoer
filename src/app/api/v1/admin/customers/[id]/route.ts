import { json, revisionOf, staffRoute, writeRoute } from "@/server/api";
import { getCustomer, updateCustomer } from "@/server/customers";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ db, params }) => json(await getCustomer(db, params.id!)));
export const PUT = writeRoute("staff", "customer.update", schemas.customer, ({ tx, actor, id, body, request }) => updateCustomer(tx, actor, id, { ...body, revision: revisionOf(request) }));
