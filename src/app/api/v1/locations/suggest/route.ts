import { json, publicGet } from "@/server/api";
import { parseLocale } from "@/i18n/config";
import type { Locale } from "@/generated/prisma/client";
import { getLocations, suggestLocations } from "@/server/locations";
import { limitClient } from "@/server/rate-limit";

export const GET = publicGet(async ({ request, db }) => {
  await limitClient(db, request, "suggest", 300, 60);
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const locale = parseLocale(params.get("locale") ?? undefined).toUpperCase() as Locale;
  return json({ places: query.length < 3 ? [] : await suggestLocations(db, getLocations(), query, locale) });
});
