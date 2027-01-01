import { json, publicRoute } from "@/server/api";
import { previewInvitation } from "@/server/invitations";
import { schemas } from "@/server/schemas";

// Anahtar adrese yazılmasın diye POST'tur; daveti tüketmez.
export const POST = publicRoute(schemas.loginVerify, async ({ db, body }) => json(await previewInvitation(db, body.token)));
