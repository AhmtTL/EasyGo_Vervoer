import { json, publicRoute } from "@/server/api";
import { publicStarts } from "@/server/availability";
import { currentDrive } from "@/server/drive";
import { createRouter } from "@/integrations/routing";
import { getEnv } from "@/server/env";
import { getLocations } from "@/server/locations";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

/** Yalnız uygun başlangıçlar; neden dolu olduğu, araç, şoför veya müşteri bilgisi verilmez. */
export const POST = publicRoute(schemas.availability, async ({ request, db, body }) => {
  await limitClient(db, request, "availability", 60, 60);
  return json(await publicStarts(db, { locations: getLocations(), route: createRouter(getEnv()), drive: currentDrive() }, body));
});
