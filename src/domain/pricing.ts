import { Temporal } from "temporal-polyfill";
import { TIME_ZONE } from "@/domain/local-time";

/** Tutarlar EUR sentidir, oranlar baz puandır (10000 = ×1,00 veya %100). Hesap tam sayıyla yapılır, yalnız sonuç yuvarlanır. */
export interface Tariff {
  perKmCents: number;
  minimumCents: number;
  vatBps: number;
  startEnabled: boolean;
  startCents: number;
  perMinuteEnabled: boolean;
  perMinuteCents: number;
  perStopEnabled: boolean;
  perStopCents: number;
  waitingEnabled: boolean;
  waitingPerMinuteCents: number;
  nightEnabled: boolean;
  nightMultiplierBps: number;
  nightStartMinute: number;
  nightEndMinute: number;
  weekendEnabled: boolean;
  weekendMultiplierBps: number;
  holidayEnabled: boolean;
  holidayMultiplierBps: number;
  outOfRegionEnabled: boolean;
  outOfRegionCents: number;
  emptyDriveEnabled: boolean;
  emptyDrivePerKmCents: number;
  returnDiscountEnabled: boolean;
  returnDiscountBps: number;
  /** Etkin tatillerin Amsterdam takvim günleri. */
  holidays: string[];
  fixedRoutes: FixedRule[];
}

export interface FixedRule {
  id: string;
  originAreaId: string;
  destinationAreaId: string;
  direction: "ONE_WAY" | "BOTH";
  vehicleClass: string;
  priceCents: number | null;
  active: boolean;
  /** ISO anlar; bitiş anı hariçtir. */
  validFrom: string | null;
  validUntil: string | null;
}

export interface PricedRide {
  metres: number;
  seconds: number;
  pickupAt: string;
  /** Alış ve varış dışındaki duraklar. */
  extraStops?: number;
  /** Önceden kararlaştırılmış bekleme; sürüş süresine dahil değildir. */
  waitingMinutes?: number;
  /** Noktanın doğrulanmış yerleşim kimliğiyle eşleşen bölgeler. Ad benzerliği eşleşme sayılmaz. */
  originAreaIds?: string[];
  destinationAreaIds?: string[];
  vehicleClass?: string;
  outOfRegion?: boolean;
  emptyMetres?: number;
  isReturn?: boolean;
}

export type Factor = "night" | "weekend" | "holiday";
export interface PriceResult {
  source: "FIXED" | "DISTANCE";
  fixedRouteId: string | null;
  grossCents: number;
  vatCents: number;
  /** Kalemler bilgi içindir ve tek tek yuvarlanır; toplam ayrıca hassas hesaplanır. */
  lines: { distanceCents: number; startCents: number; timeCents: number; stopCents: number; waitingCents: number; outOfRegionCents: number; emptyDriveCents: number };
  factor: { name: Factor; bps: number } | null;
  minimumApplied: boolean;
  discountBps: number;
}

const FULL = 10_000;
const half = (numerator: bigint, denominator: bigint) => Number((2n * numerator + denominator) / (2n * denominator));

function check(name: string, value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} sıfır veya pozitif tam sayı olmalı`);
}

/** KDV dahil tutarın içindeki vergi; üstüne ikinci kez eklenmez. */
export const includedVat = (grossCents: number, vatBps: number) => grossCents - half(BigInt(grossCents) * BigInt(FULL), BigInt(FULL + vatBps));

/** Alış anının Amsterdam saatine göre geçerli ve açık katsayılardan en yükseği. Katsayılar çarpılmaz. */
export function activeFactor(tariff: Tariff, pickupAt: string): PriceResult["factor"] {
  const local = Temporal.Instant.from(pickupAt).toZonedDateTimeISO(TIME_ZONE);
  const minute = local.hour * 60 + local.minute;
  const { nightStartMinute: start, nightEndMinute: end } = tariff;
  const night = start < end ? minute >= start && minute < end : minute >= start || minute < end;
  const candidates: [Factor, boolean, number][] = [
    ["night", tariff.nightEnabled && night, tariff.nightMultiplierBps],
    ["weekend", tariff.weekendEnabled && local.dayOfWeek >= 6, tariff.weekendMultiplierBps],
    ["holiday", tariff.holidayEnabled && tariff.holidays.includes(local.toPlainDate().toString()), tariff.holidayMultiplierBps],
  ];
  let best: PriceResult["factor"] = null;
  for (const [name, applies, bps] of candidates) if (applies && bps > (best?.bps ?? FULL)) best = { name, bps };
  return best;
}

export function findFixedRoute(rules: FixedRule[], ride: PricedRide): FixedRule | undefined {
  if (ride.extraStops) return undefined;
  const at = Date.parse(ride.pickupAt);
  const from = ride.originAreaIds ?? [];
  const to = ride.destinationAreaIds ?? [];
  return rules.find(
    (rule) =>
      rule.active &&
      rule.priceCents !== null &&
      rule.vehicleClass === (ride.vehicleClass ?? "STANDARD") &&
      (!rule.validFrom || Date.parse(rule.validFrom) <= at) &&
      (!rule.validUntil || at < Date.parse(rule.validUntil)) &&
      ((from.includes(rule.originAreaId) && to.includes(rule.destinationAreaId)) || (rule.direction === "BOTH" && from.includes(rule.destinationAreaId) && to.includes(rule.originAreaId))),
  );
}

/** BR-02 ve BR-03. Sabit fiyat tek başına toplamdır; aksi hâlde mesafe, süre, katsayı, ekler, dönüş indirimi ve minimum. */
export function priceRide(tariff: Tariff, ride: PricedRide): PriceResult {
  const { metres, seconds, extraStops = 0, waitingMinutes = 0, emptyMetres = 0 } = ride;
  for (const [name, value] of Object.entries({ metres, seconds, extraStops, waitingMinutes, emptyMetres })) check(name, value);

  const fixed = findFixedRoute(tariff.fixedRoutes, ride);
  if (fixed) {
    const grossCents = fixed.priceCents!;
    return {
      source: "FIXED",
      fixedRouteId: fixed.id,
      grossCents,
      vatCents: includedVat(grossCents, tariff.vatBps),
      lines: { distanceCents: 0, startCents: 0, timeCents: 0, stopCents: 0, waitingCents: 0, outOfRegionCents: 0, emptyDriveCents: 0 },
      factor: null,
      minimumApplied: false,
      discountBps: 0,
    };
  }

  // Ortak payda 3000: metre / 1000 ve saniye / 60 kesirsiz toplanır.
  const UNIT = 3000n;
  const cents = (on: boolean, value: number, times = 1) => (on ? BigInt(value) * BigInt(times) * UNIT : 0n);
  const distance = BigInt(metres) * BigInt(tariff.perKmCents) * 3n;
  const start = cents(tariff.startEnabled, tariff.startCents);
  const time = tariff.perMinuteEnabled ? BigInt(seconds) * BigInt(tariff.perMinuteCents) * 50n : 0n;
  const stop = cents(tariff.perStopEnabled, tariff.perStopCents, extraStops);
  const waiting = cents(tariff.waitingEnabled, tariff.waitingPerMinuteCents, waitingMinutes);
  const region = cents(tariff.outOfRegionEnabled && Boolean(ride.outOfRegion), tariff.outOfRegionCents);
  const empty = tariff.emptyDriveEnabled ? BigInt(emptyMetres) * BigInt(tariff.emptyDrivePerKmCents) * 3n : 0n;

  const factor = activeFactor(tariff, ride.pickupAt);
  const full = BigInt(FULL);
  // Payda: UNIT × 10000 (katsayı) × 10000 (indirim).
  const denominator = UNIT * full * full;
  const minimum = BigInt(tariff.minimumCents) * denominator;
  const standard = ((start + distance + time) * BigInt(factor?.bps ?? FULL) + (stop + waiting + region + empty) * full) * full;
  const discountBps = ride.isReturn && tariff.returnDiscountEnabled ? tariff.returnDiscountBps : 0;
  const discounted = ((standard > minimum ? standard : minimum) / full) * BigInt(FULL - discountBps);
  const minimumApplied = standard < minimum || discounted < minimum;
  const grossCents = half(discounted > minimum ? discounted : minimum, denominator);
  return {
    source: "DISTANCE",
    fixedRouteId: null,
    grossCents,
    vatCents: includedVat(grossCents, tariff.vatBps),
    lines: {
      distanceCents: half(distance, UNIT),
      startCents: half(start, UNIT),
      timeCents: half(time, UNIT),
      stopCents: half(stop, UNIT),
      waitingCents: half(waiting, UNIT),
      outOfRegionCents: half(region, UNIT),
      emptyDriveCents: half(empty, UNIT),
    },
    factor,
    minimumApplied,
    discountBps,
  };
}

type RulePeriod = Omit<FixedRule, "id">;
const pairs = ({ originAreaId: a, destinationAreaId: b, direction }: RulePeriod) => (direction === "BOTH" ? [`${a}>${b}`, `${b}>${a}`] : [`${a}>${b}`]);
const time = (value: string | null, open: number) => (value ? Date.parse(value) : open);

/** Aynı yön, araç sınıfı ve dönemde iki fiyat: hangisinin geçerli olacağı belirsizdir. */
export function rulesCollide(a: RulePeriod, b: RulePeriod): boolean {
  if (![a, b].every((rule) => rule.active && rule.priceCents !== null) || a.vehicleClass !== b.vehicleClass) return false;
  if (time(a.validFrom, -Infinity) >= time(b.validUntil, Infinity) || time(b.validFrom, -Infinity) >= time(a.validUntil, Infinity)) return false;
  return pairs(a).some((pair) => pairs(b).includes(pair));
}

export function findCollision<T extends RulePeriod>(rules: T[]): [T, T] | undefined {
  for (const [index, a] of rules.entries()) for (const b of rules.slice(index + 1)) if (rulesCollide(a, b)) return [a, b];
  return undefined;
}

/** Alış anında geçerli yayımlanmış sürüm: başlangıcı gelmiş olanların en yenisi. */
export function versionAt<T extends { effectiveFrom: Date | null }>(published: T[], at: Date): T | undefined {
  return published.filter((version) => version.effectiveFrom && version.effectiveFrom <= at).sort((a, b) => b.effectiveFrom!.getTime() - a.effectiveFrom!.getTime())[0];
}
