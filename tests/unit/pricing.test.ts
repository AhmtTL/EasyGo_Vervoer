import { expect, it } from "vitest";
import { estimateCosts } from "@/domain/costs";
import { dutchHolidays, easterSunday } from "@/domain/holidays";
import { activeFactor, findCollision, priceRide, versionAt, type FixedRule, type PricedRide, type Tariff } from "@/domain/pricing";

const tariff: Tariff = {
  perKmCents: 300, minimumCents: 1000, vatBps: 900,
  startEnabled: false, startCents: 400, perMinuteEnabled: false, perMinuteCents: 20, perStopEnabled: false, perStopCents: 250, waitingEnabled: false, waitingPerMinuteCents: 50,
  nightEnabled: false, nightMultiplierBps: 12_000, nightStartMinute: 1320, nightEndMinute: 360, weekendEnabled: false, weekendMultiplierBps: 11_000, holidayEnabled: false, holidayMultiplierBps: 15_000,
  outOfRegionEnabled: false, outOfRegionCents: 1500, emptyDriveEnabled: false, emptyDrivePerKmCents: 100, returnDiscountEnabled: false, returnDiscountBps: 1000,
  holidays: ["2027-04-27"], fixedRoutes: [],
};
const weekday = "2027-02-10T11:00:00Z";
/** Cumartesi 23.30 Amsterdam. */
const weekendNight = "2027-02-13T22:30:00Z";
const ride: PricedRide = { metres: 20_000, seconds: 1800, pickupAt: weekday };
const route: FixedRule = { id: "r1", originAreaId: "baarn", destinationAreaId: "utrecht", direction: "BOTH", vehicleClass: "STANDARD", priceCents: 7000, active: true, validFrom: null, validUntil: null };
const price = (changes: Partial<Tariff> = {}, rideChanges: Partial<PricedRide> = {}) => priceRide({ ...tariff, ...changes }, { ...ride, ...rideChanges }).grossCents;

it("standart tarife: 20 km €60, kısa ritte tek minimum, kapalı kalem eklenmez", () => {
  expect(priceRide(tariff, ride)).toMatchObject({ source: "DISTANCE", grossCents: 6000, vatCents: 495, minimumApplied: false, factor: null });
  expect(priceRide(tariff, { ...ride, metres: 2000 })).toMatchObject({ grossCents: 1000, minimumApplied: true });
  expect(price({}, { pickupAt: weekendNight, extraStops: 2, waitingMinutes: 30, outOfRegion: true, emptyMetres: 9000, isReturn: true })).toBe(6000);
});

it("AT-6: açılış, kilometre ve dakika en yüksek tek katsayıyla €84 eder", () => {
  const on = { startEnabled: true, perMinuteEnabled: true, nightEnabled: true, weekendEnabled: true };
  expect(priceRide({ ...tariff, ...on }, { ...ride, pickupAt: weekendNight })).toMatchObject({ grossCents: 8400, factor: { name: "night", bps: 12_000 } });
  expect(price(on)).toBe(7000);
});

it("katsayı Amsterdam saatine göredir; gece aralığının sonu hariçtir", () => {
  const night = { ...tariff, nightEnabled: true, weekendEnabled: true, holidayEnabled: true };
  // Kışın 22.00 Amsterdam = 21.00Z, yazın 20.00Z.
  expect(activeFactor(night, "2027-02-10T20:59:00Z")).toBeNull();
  expect(activeFactor(night, "2027-02-10T21:00:00Z")?.name).toBe("night");
  expect(activeFactor(night, "2027-07-14T20:00:00Z")?.name).toBe("night");
  expect(activeFactor(night, "2027-02-10T05:00:00Z")).toBeNull();
  expect(activeFactor(night, "2027-04-27T21:30:00Z")).toEqual({ name: "holiday", bps: 15_000 });
});

it("ekler katsayıyla çarpılmaz; dönüş indirimi minimumun altına inmez", () => {
  expect(price({ perStopEnabled: true, waitingEnabled: true, outOfRegionEnabled: true, emptyDriveEnabled: true, nightEnabled: true }, { pickupAt: weekendNight, extraStops: 1, waitingMinutes: 10, outOfRegion: true, emptyMetres: 5000 })).toBe(7200 + 250 + 500 + 1500 + 500);
  expect(price({ returnDiscountEnabled: true }, { isReturn: true })).toBe(5400);
  expect(price({ returnDiscountEnabled: true }, { isReturn: true, metres: 3500 })).toBe(1000);
});

it("kuruş yalnız sonda yuvarlanır; geçersiz girdi hesaplanmaz", () => {
  expect(price({}, { metres: 12_345 })).toBe(3704);
  expect(() => price({}, { metres: -1 })).toThrow(RangeError);
  expect(() => price({}, { seconds: 1.5 })).toThrow(RangeError);
});

it("sabit rota: yön, dönem, durak ve boş fiyat", () => {
  const between: Partial<PricedRide> = { originAreaIds: ["baarn"], destinationAreaIds: ["utrecht"] };
  const back: Partial<PricedRide> = { originAreaIds: ["utrecht"], destinationAreaIds: ["baarn"] };
  const all = { startEnabled: true, nightEnabled: true };
  expect(priceRide({ ...tariff, ...all, fixedRoutes: [route] }, { ...ride, ...between, pickupAt: weekendNight })).toMatchObject({ source: "FIXED", fixedRouteId: "r1", grossCents: 7000 });
  expect(price({ fixedRoutes: [route] }, back)).toBe(7000);
  expect(price({ fixedRoutes: [{ ...route, direction: "ONE_WAY" }] }, back)).toBe(6000);
  expect(price({ fixedRoutes: [route] }, { ...between, extraStops: 1 })).toBe(6000);
  expect(price({ fixedRoutes: [{ ...route, priceCents: null }] }, between)).toBe(6000);
  expect(price({ fixedRoutes: [{ ...route, active: false }] }, between)).toBe(6000);
  expect(price({ fixedRoutes: [{ ...route, validUntil: weekday }] }, between)).toBe(6000);
  expect(price({ fixedRoutes: [{ ...route, validFrom: weekday }] }, between)).toBe(7000);
});

it("aynı dönem ve yönde iki fiyat çakışır; bitişik dönem çakışmaz", () => {
  const [jan, feb] = ["2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z"];
  const back = { ...route, id: "r2", originAreaId: "utrecht", destinationAreaId: "baarn", direction: "ONE_WAY" as const };
  expect(findCollision([route, back])?.[1].id).toBe("r2");
  expect(findCollision([{ ...route, direction: "ONE_WAY" }, back])).toBeUndefined();
  expect(findCollision([route, { ...back, active: false }])).toBeUndefined();
  expect(findCollision([{ ...route, validFrom: jan, validUntil: feb }, { ...back, validFrom: feb }])).toBeUndefined();
});

it("alış anında geçerli en yeni sürüm seçilir", () => {
  const versions = ["2027-01-01", "2027-03-01"].map((day) => ({ day, effectiveFrom: new Date(day) }));
  expect(versionAt(versions, new Date("2027-02-28"))?.day).toBe("2027-01-01");
  expect(versionAt(versions, new Date("2027-03-01"))?.day).toBe("2027-03-01");
  expect(versionAt(versions, new Date("2026-12-31"))).toBeUndefined();
});

it("maliyet girilmemişse sonuç bilinmiyordur; dönüş yolu bir kez sayılır", () => {
  const costed = { emptyBeforeMetres: 3000, loadedMetres: 45_000, emptyAfterMetres: 45_000, totalSeconds: 6000, grossCents: 13_500, vatBps: 900 };
  expect(estimateCosts({ perKmCents: null, perHourCents: 2500, extraPerRideCents: 0 }, costed)).toMatchObject({ known: false, totalMetres: 93_000 });
  expect(estimateCosts({ perKmCents: 40, perHourCents: 2400, extraPerRideCents: 200 }, costed)).toMatchObject({ known: true, netCents: 12_385, distanceCents: 3720, timeCents: 4000, totalCents: 7920, resultCents: 4465 });
});

it("Hollanda tatilleri: Paskalya ve pazara gelen Koningsdag", () => {
  expect([2024, 2025, 2027].map(easterSunday)).toEqual(["2024-03-31", "2025-04-20", "2027-03-28"]);
  const day = (year: number, name: string) => dutchHolidays(year).find((item) => item.name === name)?.date;
  expect([day(2025, "Koningsdag"), day(2027, "Koningsdag")]).toEqual(["2025-04-26", "2027-04-27"]);
  expect([day(2027, "Hemelvaartsdag"), day(2027, "Tweede pinksterdag")]).toEqual(["2027-05-06", "2027-05-17"]);
});
