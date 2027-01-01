import { createRouter } from "@/integrations/routing";
import { json, publicRoute } from "@/server/api";
import { getEnv } from "@/server/env";
import { getLocations } from "@/server/locations";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";
import { previewTrip } from "@/server/trips";

/** Kayıt oluşturmaz; süreli ve bağlayıcı teklif ayrı uçtan verilir. */
export const POST = publicRoute(schemas.trip, async ({ request, db, body }) => {
  await limitClient(db, request, "trip", 60, 60);
  const env = getEnv();
  const preview = await previewTrip(db, { locations: getLocations(), route: createRouter(env) }, body.rides, body.locale);
  return json({ ...preview, attribution: env.ROUTING_MODE === "osrm" });
});
