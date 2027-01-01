import { json, staffRoute, writeRoute } from "@/server/api";
import { listPlaces, savePlace } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ db }) => json({ places: await listPlaces(db) }));
export const POST = writeRoute("staff", "place.create", schemas.place, ({ tx, actor, body }) => savePlace(tx, actor, null, 0, body), 201, 422);
