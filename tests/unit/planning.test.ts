import { expect, it } from "vitest";
import { assessRides, freeStarts, openSpans, type Busy, type DriveBetween, type Plan, type PlannedResource, type Place } from "@/domain/planning";

const at = (time: string, date = "2027-01-15") => Date.parse(`${date}T${time}:00+01:00`);
const [baarn, utrecht, soest] = ["1092", "3295", "1013"].map((settlementCode, index) => ({ latitude: 52 + index, longitude: 5, settlementCode })) as [Place, Place, Place];
// Aynı yer 0, farklı yer 20 dakika.
const drive: DriveBetween = async (from, to) => (from === to ? { metres: 0, seconds: 0 } : { metres: 10_000, seconds: 1200 });
const ride = (from: string, to: string, places: [Place, Place] = [baarn, utrecht]): Busy => ({ kind: "RIDE", start: at(from), end: at(to), ref: "EG-1", bookingId: "b", from: places[0], to: places[1] });
const resource = (id: string, type: PlannedResource["type"], busy: Busy[] = []): PlannedResource => ({ id, name: id, type, active: true, capacity: type === "VEHICLE" ? 4 : null, base: type === "VEHICLE" ? baarn : null, open: [{ start: at("08:00"), end: at("18:00") }], busy });
const plan = (busy: Busy[] = [], second = false): Plan => ({ vehicles: [resource("auto1", "VEHICLE", busy), ...(second ? [resource("auto2", "VEHICLE")] : [])], drivers: [resource("sofor1", "DRIVER", busy), ...(second ? [resource("sofor2", "DRIVER")] : [])], bufferMinutes: 15, drive });
const job = (from: string, to: string, passengers = 2) => ({ start: at(from), end: at(to), from: baarn, to: utrecht, passengers });
const kinds = async (...args: Parameters<typeof assessRides>) => (await assessRides(...args)).map((item) => [...new Set(item.conflicts.map((conflict) => conflict.kind))]);

it("BR-05: önceki işin bitişi, ara süre ve boş sürüş birlikte aranır", async () => {
  // 14.30'da biter, 14.45'e kadar ara süre, Utrecht'ten Baarn'a 20 dk: en erken 15.05.
  const busy = [ride("14:00", "14:45")];
  expect(await kinds(plan(busy), [job("14:15", "14:45")])).toEqual([["RIDE"]]);
  expect(await kinds(plan(busy), [job("15:00", "15:30")])).toEqual([["TRAVEL_BEFORE"]]);
  expect(await kinds(plan(busy), [job("15:05", "15:35")])).toEqual([[]]);
  // Sonraki iş: 13.10 + 15 + 20 = 13.45 uygun, 13.30 bitişli değil.
  expect(await kinds(plan(busy), [job("12:55", "13:25")])).toEqual([[]]);
  expect(await kinds(plan(busy), [job("13:00", "13:30")])).toEqual([["TRAVEL_AFTER"]]);
});

it("AC-10: sonraki iş varken üsse dönüş eklenmez; yaklaşma, yolculuk ve sonraki sürüş ayrıdır", async () => {
  const [alone] = await assessRides(plan(), [job("10:00", "10:30")]);
  expect([alone!.vehicle.approach, alone!.vehicle.onward, alone!.vehicle.next]).toEqual([{ metres: 0, seconds: 0 }, { metres: 10_000, seconds: 1200 }, null]);
  const [chained] = await assessRides(plan([ride("12:00", "12:45", [utrecht, soest])]), [job("10:00", "10:30")]);
  expect(chained!.vehicle.next?.ref).toBe("EG-1");
  expect(chained!.vehicle.onward).toEqual({ metres: 0, seconds: 0 });
});

it("kapasite, vardiya ve kapanış ayrı nedenlerle söylenir; ikinci araç varsa o seçilir", async () => {
  expect(await kinds(plan(), [job("10:00", "10:30", 5)])).toEqual([["CAPACITY"]]);
  expect(await kinds(plan(), [job("17:45", "18:15")])).toEqual([["HOURS"]]);
  const closed: Busy = { kind: "CLOSED", start: at("10:00"), end: at("11:00"), ref: null, bookingId: null };
  expect(await kinds(plan([closed]), [job("10:30", "11:00")])).toEqual([["CLOSED"]]);
  const [other] = await assessRides(plan([closed], true), [job("10:30", "11:00")]);
  expect([other!.vehicle.resourceId, other!.driver.resourceId, other!.freeVehicles]).toEqual(["auto2", "sofor2", ["auto2"]]);
});

it("aynı rezervasyonun yolculukları birbirini de engeller; sıra zamana göredir", async () => {
  expect(await kinds(plan(), [job("10:20", "10:50"), job("10:00", "10:30")])).toEqual([["RIDE"], []]);
});

it("AC-09: uygun başlangıçlar yalnız boşluklardır", async () => {
  const starts = await freeStarts(plan([ride("14:00", "14:45")]), { from: baarn, to: utrecht, passengers: 2, durationMs: 30 * 60_000 }, at("12:30"), at("15:45"), 15);
  expect(starts.map((start) => new Date(start + 3_600_000).toISOString().slice(11, 16))).toEqual(["12:30", "12:45", "15:15", "15:30"]);
});

it("AC-08: gün istisnası yalnız kendi gününde haftalık vardiyanın yerini alır; yaz saati geçişi bir saat kısalır", () => {
  const windows = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ resourceId: null, weekday, startMinute: 0, endMinute: 1440, validFrom: "2027-01-01", validUntil: null }));
  const closed = [{ resourceId: null, kind: "HOLIDAY" as const, dateFrom: "2027-04-27", dateTo: "2027-04-27", startMinute: null, endMinute: null }];
  expect(openSpans("a", "2027-04-26", "2027-04-28", windows, closed)).toHaveLength(2);
  const [spring] = openSpans("a", "2027-03-28", "2027-03-28", windows, []);
  expect((spring!.end - spring!.start) / 3_600_000).toBe(23);
});
