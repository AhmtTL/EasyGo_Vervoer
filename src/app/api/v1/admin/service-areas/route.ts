import { json, staffRoute, writeRoute } from "@/server/api";
import { listAreas, saveArea } from "@/server/operations";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ db }) => json({ areas: await listAreas(db) }));
export const POST = writeRoute("staff", "area.create", schemas.area, ({ tx, actor, body }) => saveArea(tx, actor, null, 0, body), 201, 422);
