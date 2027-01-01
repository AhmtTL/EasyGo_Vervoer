"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import type { TripRide } from "@/domain/trip";

const point = z.object({
  key: z.string(),
  place: z.object({ id: z.string(), label: z.string(), detail: z.string(), popular: z.boolean().optional() }).optional(),
  text: z.string(),
});
const ride = z.object({
  key: z.string(),
  kind: z.enum(["OUT", "RETURN", "EXTRA"]),
  points: z.array(point).min(2),
  date: z.string(),
  time: z.string(),
  occurrence: z.enum(["first", "second"]).optional(),
  passengers: z.number().int().min(1),
});
const schema = z.object({ rides: z.array(ride).min(1), calculate: z.boolean().optional() });

export type DraftPoint = z.infer<typeof point>;
export type DraftRide = z.infer<typeof ride>;
export type TripDraft = z.infer<typeof schema>;

const KEY = "easygo_trip";
const id = () => Math.random().toString(36).slice(2, 10);
export const newPoint = (from?: Omit<DraftPoint, "key">): DraftPoint => ({ text: "", ...from, key: id() });
export const newRide = (kind: DraftRide["kind"], points = [newPoint(), newPoint()], passengers = 1): DraftRide => ({ key: id(), kind, points, date: "", time: "", passengers });

/** Dönüş, gidişin uçlarını ters sırayla alır; ara duraklar kopyalanmaz. */
export const returnOf = (outward: DraftRide): DraftRide => newRide("RETURN", [newPoint(outward.points.at(-1)), newPoint(outward.points[0])], outward.passengers);

const empty: TripDraft = { rides: [{ key: "first", kind: "OUT", points: [{ key: "from", text: "" }, { key: "to", text: "" }], date: "", time: "", passengers: 1 }] };
let current: TripDraft | undefined;
const listeners = new Set<() => void>();

function read(): TripDraft {
  if (current) return current;
  try {
    const stored = schema.parse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    // Yeni anahtar, sunucudan boş gelen alanların kayıtlı değerle yeniden kurulmasını sağlar.
    current = { ...stored, rides: stored.rides.map((item) => ({ ...item, key: id() })) };
  } catch {
    current = empty;
  }
  return current;
}

/** Yalnız bu sekmede saklanır; adrese veya sunucuya yazılmaz. Sekme kapanınca silinir. */
export function saveDraft(next: TripDraft) {
  current = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Depolama kapalıysa taslak sayfa açık kaldıkça bellekte durur.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** Sunucu çıktısında ve ilk çizimde undefined; taslak tarayıcıda okunur. */
export const useDraft = (): TripDraft | undefined => useSyncExternalStore<TripDraft | undefined>(subscribe, read, () => undefined);
export const emptyDraft = empty;
export const readDraft = read;

export const toTrip = (rides: DraftRide[]): TripRide[] => rides.map(({ kind, points, date, time, occurrence, passengers }) => ({ kind, points: points.map(({ place }) => place?.id ?? null), date, time, occurrence, passengers }));
