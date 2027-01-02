import { addDays } from "@/domain/local-time";
import { json, staffRoute } from "@/server/api";
import { ApiError } from "@/server/api-error";
import { currentDrive } from "@/server/drive";
import { calendar } from "@/server/requests";

const day = /^\d{4}-\d{2}-\d{2}$/;

/** [from, to) yerel günler, en çok 45 gün. */
export const GET = staffRoute("staff", async ({ request, db }) => {
  const query = new URL(request.url).searchParams;
  const [from, to] = [query.get("from") ?? "", query.get("to") ?? ""];
  if (!day.test(from) || !day.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || to <= from || to > addDays(from, 45)) throw new ApiError(400, "INVALID_PERIOD");
  return json(await calendar(db, currentDrive(), from, to));
});
