import type { Locale } from "@/generated/prisma/client";
import { createLocations, type LocationProvider, type VerifiedLocation } from "@/integrations/locations";
import { ApiError } from "@/server/api-error";
import type { Db } from "@/server/db";
import { getEnv } from "@/server/env";

export interface PlaceSuggestion {
  id: string;
  label: string;
  detail: string;
  popular?: boolean;
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const getLocations = () => createLocations(getEnv());

/** Dış sağlayıcının hatası tek koda iner; arama metni günlüğe yazılmaz. */
async function ask<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    console.error("adres hizmeti yanıt vermedi:", (error as Error).name);
    throw new ApiError(503, "LOCATIONS_UNAVAILABLE");
  }
}

/** Müşteriye açık ve konumu doğrulanmış yerler. */
export async function visiblePlaces(db: Db, locale: Locale): Promise<PlaceSuggestion[]> {
  const places = await db.popularPlace.findMany({
    where: { active: true, latitude: { not: null }, longitude: { not: null } },
    include: { translations: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return places.map(({ id, address, translations }) => {
    const text = translations.find((item) => item.locale === locale) ?? translations[0];
    return { id: `place:${id}`, label: text?.name ?? address, detail: text?.meetingPoint ?? address, popular: true };
  });
}

/** Varışı bu yer olan yolculukta alış yerine istenen varış saati sorulur. */
export async function airportId(db: Db): Promise<string | undefined> {
  const place = await db.popularPlace.findFirst({ where: { code: "schiphol", active: true }, select: { id: true } });
  return place ? `place:${place.id}` : undefined;
}

/** Popüler yerler her dildeki adıyla ve adresiyle bulunur, sonra sağlayıcının adresleri gelir. */
export async function suggestLocations(db: Db, provider: LocationProvider, query: string, locale: Locale): Promise<PlaceSuggestion[]> {
  const wanted = query.toLowerCase().split(/\s+/);
  const [places, names, addresses] = await Promise.all([
    visiblePlaces(db, locale),
    db.popularPlace.findMany({ where: { active: true }, select: { id: true, address: true, translations: { select: { name: true } } } }),
    ask(provider.suggest(query)),
  ]);
  const matches = new Set(
    names.filter(({ address, translations }) => [address, ...translations.map((item) => item.name)].some((name) => wanted.every((word) => name.toLowerCase().includes(word)))).map(({ id }) => `place:${id}`),
  );
  return [...places.filter((place) => matches.has(place.id)), ...addresses.map(({ ref, label, detail }) => ({ id: `address:${ref}`, label, detail }))];
}

export async function findLocation(db: Db, provider: LocationProvider, id: string, locale: Locale): Promise<VerifiedLocation | undefined> {
  const [kind, ref = ""] = id.split(/:(.*)/s);
  if (kind === "address") return ask(provider.lookup(ref));
  if (kind !== "place" || !uuid.test(ref)) return undefined;
  const place = await db.popularPlace.findFirst({ where: { id: ref, active: true }, include: { translations: true } });
  if (!place?.latitude || !place.longitude) return undefined;
  const text = place.translations.find((item) => item.locale === locale);
  return {
    source: "POPULAR",
    sourceRef: place.id,
    label: text?.name ?? place.address,
    detail: text?.meetingPoint ?? place.address,
    settlementCode: place.settlementCode,
    settlementName: null,
    latitude: place.latitude.toNumber(),
    longitude: place.longitude.toNumber(),
  };
}
