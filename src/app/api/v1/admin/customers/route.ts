import { json, staffRoute, writeRoute } from "@/server/api";
import { createCustomer, listCustomers } from "@/server/customers";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ request, db }) => {
  const query = new URL(request.url).searchParams;
  return json(await listCustomers(db, { search: query.get("q") ?? "", page: Math.max(1, Number.parseInt(query.get("page") ?? "1", 10) || 1) }));
});
export const POST = writeRoute("staff", "customer.create", schemas.customer, ({ tx, actor, body }) => createCustomer(tx, actor, body), 201);
