import { json, staffRoute, writeRoute } from "@/server/api";
import { createDraft, listTariffs } from "@/server/pricing";

export const GET = staffRoute("staff", async ({ db }) => json({ versions: (await listTariffs(db)).versions }));
/** Yayımlanmış son sürümden taslak açar; açık taslak varsa onu döndürür. */
export const POST = writeRoute("staff", "pricing.draft", null, ({ tx, actor }) => createDraft(tx, actor), 201);
