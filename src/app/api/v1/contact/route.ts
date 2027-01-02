import { json, publicWrite } from "@/server/api";
import { createContact } from "@/server/contact";
import { limit, limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

export const POST = publicWrite("contact.create", schemas.contact, async ({ request, db, body, once }) => {
  await limitClient(db, request, "contact", 20, 3600);
  await limit(db, `contact:${body.email.toLowerCase()}`, 5, 3600);
  await once((tx) => createContact(tx, body));
  return json({ status: "received" }, 202);
});
