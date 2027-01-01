import { z } from "zod";
import type { Env } from "@/server/env";

/** Seçilmiş ve sağlayıcıdan doğrulanmış nokta. */
export interface VerifiedLocation {
  source: "PDOK" | "FIXTURE" | "POPULAR";
  sourceRef: string;
  label: string;
  detail: string;
  settlementCode: string | null;
  settlementName: string | null;
  latitude: number;
  longitude: number;
}
export interface LocationSuggestion {
  ref: string;
  label: string;
  detail: string;
}

/** Ulaşılamayan sağlayıcı hata fırlatır; boş liste yalnız "bulunamadı" demektir. */
export interface LocationProvider {
  suggest(query: string): Promise<LocationSuggestion[]>;
  lookup(ref: string): Promise<VerifiedLocation | undefined>;
}

const LIMIT = 6;
const TIMEOUT = 5_000;

/** Yerel örnek sokaklar. Adlar ve orta noktalar PDOK'tan okundu (2027-01-01); ev numarası yoktur. */
const fixtures: [ref: string, street: string, town: string, code: string, longitude: number, latitude: number][] = [
  ["baarn-brink", "Brink", "Baarn", "1092", 5.292754, 52.211825],
  ["baarn-laanstraat", "Laanstraat", "Baarn", "1092", 5.287658, 52.211765],
  ["utrecht-croeselaan", "Croeselaan", "Utrecht", "3295", 5.110313, 52.083301],
  ["utrecht-catharijnesingel", "Catharijnesingel", "Utrecht", "3295", 5.117727, 52.085895],
  ["soest-raadhuisplein", "Raadhuisplein", "Soest", "1013", 5.293677, 52.17669],
  ["eemnes-laarderweg", "Laarderweg", "Eemnes", "1037", 5.255414, 52.253628],
  ["hilversum-stationsplein", "Stationsplein", "Hilversum", "1036", 5.180638, 52.226844],
  ["amersfoort-stationsplein", "Stationsplein", "Amersfoort", "1664", 5.373041, 52.152829],
  ["amsterdam-damrak", "Damrak", "Amsterdam", "3594", 4.895806, 52.375134],
  ["bilthoven-julianalaan", "Julianalaan", "Bilthoven", "2935", 5.215159, 52.131929],
  ["leusden-hamersveldseweg", "Hamersveldseweg", "Leusden", "2638", 5.422996, 52.12002],
  // Örnek yol verisinde karşılığı yoktur; "rota bulunamadı" durumunu gösterir.
  ["denburg-parkstraat", "Parkstraat", "Den Burg", "2740", 4.798778, 53.053865],
];

const words = (text: string) => text.toLowerCase().split(/[\s,]+/).filter(Boolean);

export const fixtureLocations: LocationProvider = {
  async suggest(query) {
    const wanted = words(query);
    return fixtures
      .filter(([, street, town]) => wanted.every((word) => words(`${street} ${town}`).some((part) => part.startsWith(word))))
      .slice(0, LIMIT)
      .map(([ref, street, town]) => ({ ref, label: street, detail: town }));
  },
  async lookup(ref) {
    const found = fixtures.find(([key]) => key === ref);
    if (!found) return undefined;
    const [, street, town, settlementCode, longitude, latitude] = found;
    return { source: "FIXTURE", sourceRef: ref, label: street, detail: town, settlementCode, settlementName: town, latitude, longitude };
  },
};

const suggestions = z.object({ response: z.object({ docs: z.array(z.object({ id: z.string(), weergavenaam: z.string() })) }) });
const details = z.object({
  response: z.object({
    docs: z.array(z.object({ id: z.string(), weergavenaam: z.string(), woonplaatscode: z.string().optional(), woonplaatsnaam: z.string().optional(), centroide_ll: z.string() })),
  }),
});
const pdokRef = /^(adr|weg|pcd)-[0-9a-f]{32}$/;

/** "Stationsplein 10, 3743KL Baarn" → başlık ve ayrıntı. */
function split(name: string) {
  const comma = name.indexOf(", ");
  return comma < 0 ? { label: name, detail: "" } : { label: name.slice(0, comma), detail: name.slice(comma + 2) };
}

/** WGS84 noktası boylam–enlem sırasındadır; Hollanda dışı değer sıra hatası sayılır. */
function point(text: string) {
  const match = /^POINT\((-?[\d.]+) (-?[\d.]+)\)$/.exec(text);
  const [longitude, latitude] = [Number(match?.[1]), Number(match?.[2])];
  if (!(longitude > 3.2 && longitude < 7.3 && latitude > 50.7 && latitude < 53.7)) throw new Error("PDOK noktası okunamadı");
  return { longitude, latitude };
}

export function pdokLocations(baseUrl: string): LocationProvider {
  const call = async (path: string, params: Record<string, string>) => {
    const url = new URL(path, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
    if (!response.ok) throw new Error(`PDOK ${response.status}`);
    return response.json() as Promise<unknown>;
  };
  return {
    async suggest(query) {
      const { response } = suggestions.parse(await call("suggest", { q: query, rows: String(LIMIT), fq: "type:(adres OR weg OR postcode)" }));
      return response.docs.filter((item) => pdokRef.test(item.id)).map((item) => ({ ref: item.id, ...split(item.weergavenaam) }));
    },
    async lookup(ref) {
      if (!pdokRef.test(ref)) return undefined;
      const { response } = details.parse(await call("lookup", { id: ref, fl: "id,weergavenaam,woonplaatscode,woonplaatsnaam,centroide_ll" }));
      const found = response.docs[0];
      if (!found) return undefined;
      return { source: "PDOK", sourceRef: found.id, ...split(found.weergavenaam), settlementCode: found.woonplaatscode ?? null, settlementName: found.woonplaatsnaam ?? null, ...point(found.centroide_ll) };
    },
  };
}

export const createLocations = (env: Pick<Env, "ROUTING_MODE" | "PDOK_BASE_URL">): LocationProvider => (env.ROUTING_MODE === "osrm" ? pdokLocations(env.PDOK_BASE_URL!) : fixtureLocations);
