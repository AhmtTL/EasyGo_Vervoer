import { z } from "zod";
import { json, staffRoute, writeRoute } from "@/server/api";
import { createResource, listResources } from "@/server/resources";
import { schemas } from "@/server/schemas";

export const GET = staffRoute("staff", async ({ request, db }) => {
  const type = z.enum(["VEHICLE", "DRIVER"]).safeParse(new URL(request.url).searchParams.get("type"));
  return json({ resources: await listResources(db, type.data) });
});

// allowDuplicate: benzer ad veya telefon uyarısını gören kişi bilerek devam eder.
const body = z.object({ resource: schemas.resource, allowDuplicate: z.boolean().default(false) });
export const POST = writeRoute("staff", "resource.create", body, ({ tx, actor, body: input }) => createResource(tx, actor, input.resource, input.allowDuplicate), 201);
