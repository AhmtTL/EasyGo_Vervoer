import type { PlaceOption } from "@/components/patterns/address-autocomplete";

/** Arama yalnız kendi sunucumuza gider; sağlayıcıyı sunucu seçer. */
export const searchPlaces = (locale: string) => async (query: string, signal: AbortSignal) => {
  const response = await fetch(`/api/v1/locations/suggest?${new URLSearchParams({ q: query, locale })}`, { signal });
  if (!response.ok) throw new Error("LOCATIONS_UNAVAILABLE");
  return ((await response.json()) as { places: PlaceOption[] }).places;
};
