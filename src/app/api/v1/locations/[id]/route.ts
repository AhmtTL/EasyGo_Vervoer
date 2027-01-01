import { json, publicGet } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { findLocation, getLocations } from "@/server/locations";
import { limitClient } from "@/server/rate-limit";

export const GET = publicGet(async ({ request, db, params }) => {
  await limitClient(db, request, "location", 120, 60);
  const location = await findLocation(db, getLocations(), decodeURIComponent(params.id ?? "").slice(0, 100), "NL");
  if (!location) throw new ApiError(404, "NOT_FOUND");
  return json({ location });
});
