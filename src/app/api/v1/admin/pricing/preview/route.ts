import { json, readBody, staffRoute } from "@/server/api";
import { previewPrices } from "@/server/pricing";
import { schemas } from "@/server/schemas";

export const POST = staffRoute("staff", async ({ request, db }) => json(await previewPrices(db, await readBody(request, schemas.pricePreview, 422))));
