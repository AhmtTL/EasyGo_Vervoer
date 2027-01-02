import { staffRoute } from "@/server/api";
import { currentStore, openDocument, pdfResponse } from "@/server/documents";

export const GET = staffRoute("staff", async ({ db, params }) => pdfResponse(await openDocument(db, currentStore(), params.id!)));
