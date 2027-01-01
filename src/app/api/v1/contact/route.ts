import { json, publicRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { createContact } from "@/server/contact";
import { writeOnce } from "@/server/idempotency";
import { limit, limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.contact, async ({ request, db, body }) => {
  const key = request.headers.get("idempotency-key");
  if (!key || key.length > 200) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");
  await limitClient(db, request, "contact", 20, 3600);
  await limit(db, `contact:${body.email.toLowerCase()}`, 5, 3600);
  await writeOnce(db, { actorKey: "public", action: "contact.create", key, body }, (tx) => createContact(tx, body));
  return json({ status: "received" }, 202);
});
