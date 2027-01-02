import { staffRoute } from "@/server/api";
import { openEvidence } from "@/server/cancellations";
import { currentStore } from "@/server/documents";

export const GET = staffRoute("staff", async ({ db, params }) => {
  const { type, extension, content } = await openEvidence(db, currentStore(), params.id!);
  return new Response(new Uint8Array(content), { headers: { "content-type": type, "content-disposition": `inline; filename="bewijs.${extension}"`, "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
});
