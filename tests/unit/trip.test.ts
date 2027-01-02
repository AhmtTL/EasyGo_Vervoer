import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { normalizePhone } from "@/domain/contact";
import { toLocal } from "@/domain/local-time";
import { checkTrip, nextSlot, pickupForArrival, pickupInstant, type TripRide } from "@/domain/trip";
import { fixtureLocations, pdokLocations } from "@/integrations/locations";
import { fixtureRouter, osrmRouter } from "@/integrations/routing";

const limits = { slotMinutes: 15, minimumNoticeMinutes: 120, maximumAdvanceDays: 180, capacity: 4 };
const now = new Date("2027-01-14T12:00:00Z");
const ride = (change: Partial<TripRide> = {}): TripRide => ({ kind: "OUT", points: ["a", "b"], date: "2027-01-15", time: "14:00", passengers: 2, ...change });
const problems = (...rides: TripRide[]) => checkTrip(rides, limits, now).map(({ ride: index, field, problem }) => `${index}.${field}:${problem}`);

it("BR-01: eksik, aynı, geçmiş, çok ileri ve fazla yolcu alan alan bildirilir", () => {
  expect(problems(ride())).toEqual([]);
  expect(problems(ride({ points: [null, "b"], date: "", time: "" }))).toEqual(["0.point.0:PLACE", "0.date:DATE", "0.time:TIME"]);
  expect(problems(ride({ passengers: 5 }))).toEqual(["0.passengers:CAPACITY"]);
  expect(problems(ride({ date: "2027-01-14", time: "14:45" }))).toEqual(["0.time:TOO_SOON"]);
  expect(problems(ride({ date: "2027-01-14", time: "15:00" }))).toEqual([]);
  expect(problems(ride({ date: "2027-07-14" }))).toEqual(["0.date:TOO_FAR"]);
  expect(problems(ride({ time: "14:07" }))).toEqual(["0.time:TIME"]);
});

it("EC-26: yalnız ardışık aynı nokta reddedilir; A→B→A ve ayrı dönüş geçerlidir", () => {
  expect(problems(ride({ points: ["a", "a"] }))).toEqual(["0.point.1:SAME_PLACE"]);
  expect(problems(ride({ points: ["a", "b", "b"] }))).toEqual(["0.point.2:SAME_PLACE"]);
  expect(problems(ride({ points: ["a", "b", "a"] }))).toEqual([]);
  expect(problems(ride(), ride({ kind: "RETURN", points: ["b", "a"], time: "18:00" }))).toEqual([]);
  expect(problems(ride(), ride({ kind: "RETURN", points: ["b", "a"], time: "13:00" }))).toEqual(["1.time:RETURN_EARLY"]);
});

it("saat geçişinde olmayan saat reddedilir, iki kez yaşanan saat seçtirilir", () => {
  const spring = ride({ date: "2027-03-28", time: "02:30" });
  expect(problems(spring)).toEqual(["0.time:TIME"]);
  const autumn = { date: "2027-10-31", time: "02:30" };
  const check = (change: Partial<TripRide>) => checkTrip([ride({ ...autumn, ...change })], limits, new Date("2027-10-01T00:00:00Z")).map((issue) => issue.problem);
  expect(check({})).toEqual(["TIME_TWICE"]);
  expect(check({ occurrence: "second" })).toEqual([]);
  expect([pickupInstant({ ...autumn, occurrence: "first" }), pickupInstant({ ...autumn, occurrence: "second" })]).toEqual(["2027-10-31T00:30:00Z", "2027-10-31T01:30:00Z"]);
});

it("örnek veri bilinmeyen adrese rota veya mesafe uydurmaz", async () => {
  const find = async (ref: string) => (await fixtureLocations.lookup(ref))!;
  const [brink, croeselaan, texel] = [await find("baarn-brink"), await find("utrecht-croeselaan"), await find("denburg-parkstraat")];
  expect(await fixtureRouter([brink, croeselaan])).toEqual({ metres: 20_000, seconds: 1800 });
  expect(await fixtureRouter([brink, croeselaan, brink])).toEqual({ metres: 40_000, seconds: 3600 });
  expect(await fixtureRouter([brink, texel])).toBeUndefined();
  expect(await fixtureLocations.lookup("yok")).toBeUndefined();
});

let server: Server | undefined;
afterEach(() => void server?.close());
async function serve(answers: Record<string, [number, unknown]>) {
  const seen: string[] = [];
  server = createServer((request, response) => {
    seen.push(decodeURIComponent(request.url!.replaceAll("+", " ")));
    const [status, body] = Object.entries(answers).find(([path]) => request.url!.startsWith(path))?.[1] ?? [500, {}];
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

it("PDOK yanıtını boylam–enlem sırasıyla okur; bozuk nokta ve hata bulunamadı sayılmaz", async () => {
  const id = "adr-a9f4d6829d41abf46091fc0bd2215743";
  const doc = { id, weergavenaam: "Stationsplein 10, 3743KL Baarn", woonplaatscode: "1092", woonplaatsnaam: "Baarn", centroide_ll: "POINT(5.28343597 52.2090287)" };
  const { base, seen } = await serve({ "/v3/suggest": [200, { response: { docs: [doc] } }], "/v3/lookup": [200, { response: { docs: [doc] } }], "/kapot/lookup": [200, { response: { docs: [{ ...doc, centroide_ll: "POINT(52.2 5.28)" }] } }] });
  const pdok = pdokLocations(`${base}/v3`);
  expect(await pdok.suggest("stationsplein 10")).toEqual([{ ref: id, label: "Stationsplein 10", detail: "3743KL Baarn" }]);
  expect(seen[0]).toContain("fq=type:(adres OR weg OR postcode)");
  expect(await pdok.lookup(id)).toMatchObject({ source: "PDOK", settlementCode: "1092", longitude: 5.28343597, latitude: 52.2090287 });
  expect(await pdok.lookup("adr-1&rows=99")).toBeUndefined();
  await expect(pdokLocations(`${base}/kapot`).lookup(id)).rejects.toThrow();
  await expect(pdokLocations(`${base}/yok`).suggest("baarn")).rejects.toThrow();
});

it("OSRM: NoRoute rota yok demektir, diğer hatalar hizmet hatasıdır", async () => {
  const points = [(await fixtureLocations.lookup("baarn-brink"))!, (await fixtureLocations.lookup("utrecht-croeselaan"))!];
  const { base, seen } = await serve({ "/ok/": [200, { code: "Ok", routes: [{ distance: 20123.4, duration: 1799.6 }] }], "/geen/": [400, { code: "NoRoute" }], "/leeg/": [200, { code: "Ok", routes: [] }] });
  expect(await osrmRouter(`${base}/ok`)(points)).toEqual({ metres: 20_123, seconds: 1800 });
  expect(seen[0]).toContain("/route/v1/driving/5.292754,52.211825;5.110313,52.083301?steps=false&overview=false");
  expect(await osrmRouter(`${base}/geen`)(points)).toBeUndefined();
  await expect(osrmRouter(`${base}/leeg`)(points)).rejects.toThrow();
  await expect(osrmRouter(`${base}/fout`)(points)).rejects.toThrow();
});

describe("havalimanı varış saati", () => {
  const arrival: TripRide = { kind: "OUT", points: ["a", "b"], date: "2027-01-15", time: "00:20", arrival: true, passengers: 2 };
  it("AC-04: 00.20 varış, 45 dk sürüş ve 15 dk pay önceki gün 23.20 alış verir", () => {
    const pickup = pickupForArrival(pickupInstant(arrival)!, 45 * 60, 15);
    expect(toLocal(pickup)).toEqual({ date: "2027-01-14", time: "23:20" });
  });
  it("küsuratlı sürüşte alış erkene, önerilen saat geriye değil ileriye yuvarlanır", () => {
    expect(pickupForArrival("2027-01-15T12:00:00Z", 44 * 60 + 1, 15)).toBe("2027-01-15T11:00:00.000Z");
    expect(nextSlot(Date.parse("2027-01-15T12:01:00Z"), 15)).toBe("2027-01-15T12:15:00.000Z");
    expect(nextSlot(Date.parse("2027-01-15T12:15:00Z"), 15)).toBe("2027-01-15T12:15:00.000Z");
  });
  it("varış 5 dakikalık, alış 15 dakikalık adımla girilir", () => {
    const limits = { slotMinutes: 15, minimumNoticeMinutes: 120, maximumAdvanceDays: 180, capacity: 4 };
    const now = new Date("2027-01-10T09:00:00Z");
    expect(checkTrip([arrival], limits, now)).toEqual([]);
    expect(checkTrip([{ ...arrival, arrival: undefined }], limits, now)).toEqual([{ ride: 0, field: "time", problem: "TIME" }]);
    expect(checkTrip([{ ...arrival, time: "00:22" }], limits, now)).toEqual([{ ride: 0, field: "time", problem: "TIME" }]);
  });
});

it("telefon numarası uluslararası biçime çevrilir", () => {
  expect(normalizePhone("06 12 34 56 78")).toBe("+31612345678");
  expect(normalizePhone("0031 6-12345678")).toBe("+31612345678");
  expect(normalizePhone("+90 532 123 45 67")).toBe("+905321234567");
});
