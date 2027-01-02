import { json, readBody, staffRoute } from "@/server/api";
import { currentDrive } from "@/server/drive";
import { planQuote } from "@/server/requests";
import { schemas } from "@/server/schemas";

export const POST = staffRoute("staff", async ({ request, db, params }) => {
  const { assignments } = await readBody(request, schemas.quotePlan);
  return json(await planQuote(db, currentDrive(), params.id!, assignments.map((item) => item ?? undefined)));
});
