import { createRouter } from "@/integrations/routing";
import { json, readBody, staffRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { getLocations } from "@/server/locations";
import { schemas } from "@/server/schemas";
import { createQuote } from "@/server/trips";

export const POST = staffRoute("staff", async ({ request, db, staff }) => {
  const { rides, locale, prices = [] } = await readBody(request, schemas.trip);
  return json(await createQuote(db, { locations: getLocations(), route: createRouter(getEnv()) }, rides, locale, new Date(), { prices, actorId: staff.id, owner: staff.role === "OWNER" }), 201);
});
