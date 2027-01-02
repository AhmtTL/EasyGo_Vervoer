import { memberRoute, memberWrite } from "@/server/api";
import { currentStore, openDocument, pdfResponse } from "@/server/documents";
import { getDb } from "@/server/db";
import { mailDocument, ownDocument } from "@/server/member";
import { limit } from "@/server/rate-limit";

export const GET = memberRoute(async ({ db, member, params }) => pdfResponse(await openDocument(db, currentStore(), (await ownDocument(db, member.id, params.id!)).id)));

/** Aynı belgeyi e-postayla yeniden ister. */
export const POST = memberWrite("me.document_mail", null, async ({ tx, member, id }) => {
  await limit(getDb(), `document-mail:${member.id}`, 10, 3600);
  return mailDocument(tx, member.id, id);
});
