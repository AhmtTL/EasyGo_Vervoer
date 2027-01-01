import type { Locale } from "@/i18n/config";
import { addDays, TIME_ZONE, toLocal } from "@/domain/local-time";

const TAGS: Record<Locale, string> = { nl: "nl-NL", en: "en-GB", tr: "tr-TR" };
const SPACE = "\u00a0";

const cache = new Map<string, Intl.DateTimeFormat>();
function dateFormat(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let format = cache.get(key);
  if (!format) cache.set(key, (format = new Intl.DateTimeFormat(TAGS[locale], options)));
  return format;
}

/** Takvim günü saat diliminden etkilenmesin diye öğlen UTC ile biçimlenir. */
const day = (date: string, locale: Locale, options: Intl.DateTimeFormatOptions) =>
  dateFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

export function createFormat(locale: Locale) {
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(TAGS[locale], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

  /** Tam sent alır: € 60,00 · €60.00 · 60,00 € */
  const money = (cents: number) => {
    const sign = cents < 0 ? "-" : "";
    const amount = sign + number(Math.abs(cents) / 100, 2);
    if (locale === "tr") return `${amount}${SPACE}€`;
    return locale === "nl" ? `€${SPACE}${amount}` : `€${amount}`;
  };

  const weekday = (date: string) => day(date, locale, { weekday: "short" }).replace(".", "");
  const month = (date: string) => day(date, locale, { month: "long" });
  const monthShort = (date: string) => day(date, locale, { month: "short" }).replace(".", "");
  const parts = (date: string) => date.split("-") as [string, string, string];
  const dayNumber = (date: string) => String(Number(parts(date)[2]));

  /** 15 januari 2027 */
  const dateLong = (date: string) => `${dayNumber(date)} ${month(date)} ${parts(date)[0]}`;
  /** 15-01-2027, üç dilde aynı */
  const dateNumeric = (date: string) => parts(date).reverse().join("-");
  /** vr 15 januari 2027 · 15 Ocak 2027 Cum */
  const dateFull = (date: string) =>
    locale === "tr" ? `${dateLong(date)} ${weekday(date)}` : `${weekday(date)} ${dateLong(date)}`;

  return {
    number,
    money,
    weekday,
    dayNumber,
    dateLong,
    dateNumeric,
    dateFull,
    /** vrijdag 15 januari */
    dayHeading: (date: string) =>
      locale === "tr"
        ? `${dayNumber(date)} ${month(date)} ${day(date, locale, { weekday: "long" })}`
        : `${day(date, locale, { weekday: "long" })} ${dayNumber(date)} ${month(date)}`,
    monthYear: (date: string) => `${month(date)} ${parts(date)[0]}`,
    dateShort: (date: string) => `${dayNumber(date)} ${monthShort(date)} ${parts(date)[0]}`,
    /** 11–17 jan 2027; ay veya yıl değişirse iki uç da tam yazılır. */
    range(from: string, to: string) {
      if (from.slice(0, 7) === to.slice(0, 7)) return `${dayNumber(from)}–${this.dateShort(to)}`;
      return `${this.dateShort(from)} – ${this.dateShort(to)}`;
    },
    time: (instant: string) => toLocal(instant).time,
    dateTime: (instant: string) => `${dateFull(toLocal(instant).date)} · ${toLocal(instant).time}`,
    dateTimeNumeric: (instant: string) => `${dateNumeric(toLocal(instant).date)} · ${toLocal(instant).time}`,
    /** 15-01 · 14:15 */
    dateTimeCompact: (instant: string) => `${dateNumeric(toLocal(instant).date).slice(0, 5)} · ${toLocal(instant).time}`,
    weekdays: (monday: string) => Array.from({ length: 7 }, (_, index) => weekday(addDays(monday, index))),
  };
}

export type AppFormat = ReturnType<typeof createFormat>;
export { TIME_ZONE };

/** "60,00", "1.234,5" veya "60.00" girişini sente çevirir; belirsiz veya geçersiz değerde undefined. */
export function parseMoney(input: string, locale: Locale): number | undefined {
  const [group, decimal] = locale === "en" ? [",", "."] : [".", ","];
  const value = input.replace(/[€\s\u00a0]/g, "");
  const pattern = new RegExp(`^(-?)(\\d+|\\d{1,3}(?:\\${group}\\d{3})+)(?:\\${decimal}(\\d{1,2}))?$`);
  const match = pattern.exec(value);
  if (!match) return undefined;
  const cents = Number(match[2]!.replaceAll(group, "")) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return undefined;
  return match[1] && cents ? -cents : cents;
}

/** Form alanının başlangıç metni; parseMoney ile aynı yazımı kullanır. null boş alandır. */
export const moneyInput = (cents: number | null, locale: Locale): string => (cents === null ? "" : (cents / 100).toFixed(2).replace(".", locale === "en" ? "." : ","));
