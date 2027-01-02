"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import type { TripRide } from "@/domain/trip";
import type { QuoteView } from "@/server/trips";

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
  arrival: z.boolean().optional(),
  passengers: z.number().int().min(1),
});
const contact = z.object({ name: z.string(), email: z.string(), phone: z.string(), payment: z.enum(["ONLINE", "IN_VEHICLE"]).optional(), method: z.enum(["CASH", "PIN"]).optional() });
const schema = z.object({
  rides: z.array(ride).min(1),
  calculate: z.boolean().optional(),
  contact: contact.optional(),
  /** Sunucunun verdiği teklif; until bu cihazın saatine göre son andır. */
  quote: z.custom<OpenQuote>((value) => typeof value === "object" && value !== null && "quoteId" in value && "until" in value).optional(),
});

export type OpenQuote = QuoteView & { attribution: boolean; until: number };
export type DraftPoint = z.infer<typeof point>;
export type DraftRide = z.infer<typeof ride>;
export type DraftContact = z.infer<typeof contact>;
export type TripDraft = z.infer<typeof schema>;

const KEY = "easygo_trip";
const id = () => Math.random().toString(36).slice(2, 10);
export const newPoint = (from?: Omit<DraftPoint, "key">): DraftPoint => ({ text: "", ...from, key: id() });
export const newRide = (kind: DraftRide["kind"], points = [newPoint(), newPoint()], passengers = 1): DraftRide => ({ key: id(), kind, points, date: "", time: "", passengers });

/** Dönüş, gidişin uçlarını ters sırayla alır; ara duraklar kopyalanmaz. */
export const returnOf = (outward: DraftRide): DraftRide => newRide("RETURN", [newPoint(outward.points.at(-1)), newPoint(outward.points[0])], outward.passengers);
/** Rota, saat ve kişi sayısı kopyalanır; tarih yeniden seçilir. */
export const repeatOf = (ride: DraftRide): DraftRide => ({ ...ride, key: id(), kind: "EXTRA", points: ride.points.map((item) => newPoint(item)), date: "", occurrence: undefined });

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

/** Yalnız bu sekmede saklanır; adrese yazılmaz. Başvuru gönderilince veya sekme kapanınca silinir. */
function store(next: TripDraft) {
  current = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Depolama kapalıysa taslak sayfa açık kaldıkça bellekte durur.
  }
  for (const listener of listeners) listener();
}
export const saveDraft = (change: Partial<TripDraft>) => store({ ...read(), ...change });
/** Yolculuk değişince eski teklif geçersizdir. İletişim bilgisi kalır. */
export const saveRides = (rides: DraftRide[], calculate?: boolean) => saveDraft({ rides, calculate, quote: undefined });
export const clearDraft = () => store(empty);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** Sunucu çıktısında ve ilk çizimde undefined; taslak tarayıcıda okunur. */
export const useDraft = (): TripDraft | undefined => useSyncExternalStore<TripDraft | undefined>(subscribe, read, () => undefined);
export const emptyDraft = empty;
export const readDraft = read;

/** Teklifin bitmesine kalan dakika, yukarı yuvarlanır; süre dolunca 0. Dil ve tema değişimi süreyi etkilemez. */
export function useMinutesLeft(until: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return until ? Math.max(0, Math.ceil((until - now) / 60_000)) : 0;
}

export const toTrip = (rides: DraftRide[]): TripRide[] => rides.map(({ kind, points, date, time, occurrence, arrival, passengers }) => ({ kind, points: points.map(({ place }) => place?.id ?? null), date, time, occurrence, arrival, passengers }));
