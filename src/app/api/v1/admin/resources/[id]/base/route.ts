import { writeRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { getDb } from "@/server/db";
import { findLocation, getLocations } from "@/server/locations";
import { setBase } from "@/server/resources";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "vehicle.base", schemas.base, async ({ tx, actor, staff, id, body }) => {
  const place = await findLocation(getDb(), getLocations(), body.placeId, staff.locale);
  if (!place) throw new ApiError(422, "INVALID_INPUT", { field: "placeId" });
  return setBase(tx, actor, id, { ...place, label: [place.label, place.source === "POPULAR" ? "" : place.detail].filter(Boolean).join(", ") });
});
