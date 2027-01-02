import { createRouter } from "@/integrations/routing";
import { json, publicRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { getLocations } from "@/server/locations";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";
import { createQuote } from "@/server/trips";

export const POST = publicRoute(schemas.trip, async ({ request, db, body }) => {
  await limitClient(db, request, "trip", 60, 60);
  const env = getEnv();
  const quote = await createQuote(db, { locations: getLocations(), route: createRouter(env) }, body.rides, body.locale);
  return json({ ...quote, attribution: env.ROUTING_MODE === "osrm" }, 201);
});
