import { describe, expect, it } from "vitest";
import { addMonths, monthGrid, resolveLocalTime, startOfWeek, toLocal } from "@/domain/local-time";

describe("Amsterdam yerel saati", () => {
  it("kış ve yaz saatini doğru ana çevirir", () => {
    expect(resolveLocalTime("2027-01-15", "14:00")).toEqual({ kind: "valid", instant: "2027-01-15T13:00:00Z" });
    expect(resolveLocalTime("2027-07-15", "14:00")).toEqual({ kind: "valid", instant: "2027-07-15T12:00:00Z" });
  });
  it("ilkbaharda olmayan saati reddeder ve ilk geçerli saati verir", () => {
    expect(resolveLocalTime("2027-03-28", "02:00")).toEqual({ kind: "gap", next: "03:00" });
    expect(resolveLocalTime("2027-03-28", "02:59")).toEqual({ kind: "gap", next: "03:00" });
    expect(resolveLocalTime("2027-03-28", "03:00").kind).toBe("valid");
  });
  it("sonbaharda yinelenen saat için iki anı da verir", () => {
    expect(resolveLocalTime("2027-10-31", "02:30")).toEqual({ kind: "ambiguous", first: "2027-10-31T00:30:00Z", second: "2027-10-31T01:30:00Z" });
    expect(resolveLocalTime("2027-10-31", "03:00").kind).toBe("valid");
  });
  it.each([["2027-02-30", "10:00"], ["2027-01-15", "24:00"], ["2027-01-15", "9:00"], ["", ""]])("geçersiz girişi reddeder: %s %s", (date, time) => {
    expect(resolveLocalTime(date, time)).toEqual({ kind: "invalid" });
  });
  it("gece yarısını Amsterdam gününe yazar", () => {
    expect(toLocal("2027-01-15T23:30:00Z")).toEqual({ date: "2027-01-16", time: "00:30" });
  });
  it("takvim pazartesi başlar ve ay sonunu taşırmaz", () => {
    expect(startOfWeek("2027-01-17")).toBe("2027-01-11");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    const days = monthGrid("2027-02-10");
    expect([days[0], days.at(-1), days.length]).toEqual(["2027-02-01", "2027-02-28", 28]);
  });
});
