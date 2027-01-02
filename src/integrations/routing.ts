import { z } from "zod";
import type { VerifiedLocation } from "@/integrations/locations";
import type { Env } from "@/server/env";

export interface RouteResult {
  metres: number;
  seconds: number;
}

/** Yol bulunamazsa undefined, sağlayıcıya ulaşılamazsa hata. Kuş uçuşu mesafe hiçbir durumda kullanılmaz. */
export type RoutePoint = Pick<VerifiedLocation, "latitude" | "longitude" | "settlementCode">;
export type Router = (points: RoutePoint[]) => Promise<RouteResult | undefined>;

/** Kurgu yol verisi: yerleşim çifti → km ve dakika, iki yönde aynı. Listede olmayan çift "rota yok" sonucunu verir. */
const roads: Record<string, [km: number, minutes: number]> = {
  "1092-1092": [2, 6],
  "1092-3295": [20, 30],
  "1092-1618": [45, 45],
  "1037-1092": [5, 10],
  "1013-1092": [7, 13],
  "1092-2935": [12, 18],
  "1036-1092": [10, 18],
  "1092-3594": [40, 42],
  "1092-1664": [11, 20],
  "1092-2638": [17, 25],
  "3295-3295": [4, 14],
  "1618-3295": [47, 40],
  "3295-3594": [42, 45],
  "1664-3295": [23, 28],
  "2935-3295": [9, 18],
  "1013-3295": [19, 25],
  "1037-3295": [22, 25],
  "1036-3295": [19, 25],
  "2638-3295": [24, 28],
  "1013-1037": [8, 14],
  "1618-3594": [18, 25],
};

export const fixtureRouter: Router = async (points) => {
  let [metres, seconds] = [0, 0];
  for (const [index, to] of points.slice(1).entries()) {
    const road = roads[[points[index]!.settlementCode, to.settlementCode].sort().join("-")];
    if (!road) return undefined;
    metres += road[0] * 1000;
    seconds += road[1] * 60;
  }
  return { metres, seconds };
};

const answer = z.object({ code: z.string(), routes: z.array(z.object({ distance: z.number().nonnegative(), duration: z.number().nonnegative() })).optional() });

export const osrmRouter =
  (baseUrl: string): Router =>
  async (points) => {
    const path = points.map(({ longitude, latitude }) => `${longitude},${latitude}`).join(";");
    const url = `${baseUrl.replace(/\/$/, "")}/route/v1/driving/${path}?steps=false&overview=false`;
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    // OSRM, NoRoute ve NoSegment için de 400 ile okunur bir kod döner.
    const { code, routes } = answer.parse(await response.json());
    if (code === "NoRoute" || code === "NoSegment") return undefined;
    const route = routes?.[0];
    if (code !== "Ok" || !route) throw new Error(`OSRM ${code}`);
    return { metres: Math.round(route.distance), seconds: Math.round(route.duration) };
  };

export const createRouter = (env: Pick<Env, "ROUTING_MODE" | "OSRM_BASE_URL">): Router => (env.ROUTING_MODE === "osrm" ? osrmRouter(env.OSRM_BASE_URL!) : fixtureRouter);
