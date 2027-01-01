import { describe, expect, it } from "vitest";
import { createFormat, parseMoney } from "@/i18n/format";
import en from "@/messages/en.json";
import nl from "@/messages/nl.json";
import tr from "@/messages/tr.json";

const flatten = (value: object, prefix = ""): [string, string][] =>
  Object.entries(value).flatMap(([key, item]) => (typeof item === "string" ? [[prefix + key, item] as [string, string]] : flatten(item, `${prefix}${key}.`)));
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1]))].sort();

describe("sözlükler", () => {
  const source = flatten(nl);
  it.each([["en", en], ["tr", tr]])("%s, NL ile aynı anahtar ve değişkenleri taşır", (_, messages) => {
    const target = new Map(flatten(messages));
    expect([...target.keys()].sort()).toEqual(source.map(([key]) => key).sort());
    for (const [key, text] of source) {
      expect(target.get(key)?.trim(), key).toBeTruthy();
      expect(placeholders(target.get(key)!), key).toEqual(placeholders(text));
    }
  });
});

describe("biçimler", () => {
  const plain = (text: string) => text.replaceAll("\u00a0", " ");
  it("EUR tutarını dile göre yazar", () => {
    expect((["nl", "en", "tr"] as const).map((locale) => plain(createFormat(locale).money(123456)))).toEqual(["€ 1.234,56", "€1,234.56", "1.234,56 €"]);
  });
  it("tarihi Amsterdam gününe göre yazar", () => {
    const at = "2027-01-15T13:00:00Z";
    expect(createFormat("nl").dateTime(at)).toBe("vr 15 januari 2027 · 14:00");
    expect(createFormat("en").dateTime(at)).toBe("Fri 15 January 2027 · 14:00");
    expect(createFormat("tr").dateTime(at)).toBe("15 Ocak 2027 Cum · 14:00");
    expect(createFormat("nl").range("2027-01-11", "2027-01-17")).toBe("11–17 jan 2027");
  });
  it("para girişini sente çevirir, belirsiz girişi kabul etmez", () => {
    expect([parseMoney("60,00", "nl"), parseMoney("€ 1.234,5", "nl"), parseMoney("60.00", "en"), parseMoney("0", "tr"), parseMoney("-1", "nl")]).toEqual([6000, 123450, 6000, 0, -100]);
    expect([parseMoney("60.00", "nl"), parseMoney("1,2,3", "nl"), parseMoney("", "nl"), parseMoney("12,345", "nl")]).toEqual([undefined, undefined, undefined, undefined]);
  });
});
