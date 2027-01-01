import { addDays } from "@/domain/local-time";

/** Gregoryen Paskalya pazarı (Meeus/Jones/Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/** Öneri listesi; tarihleri ve hangilerinin sayılacağını işletme yayından önce kontrol eder. */
export function dutchHolidays(year: number): { date: string; name: string; active: boolean }[] {
  const easter = easterSunday(year);
  const kingsDay = `${year}-04-27`;
  const sunday = new Date(`${kingsDay}T12:00:00Z`).getUTCDay() === 0;
  return [
    { date: `${year}-01-01`, name: "Nieuwjaarsdag", active: true },
    { date: addDays(easter, -2), name: "Goede Vrijdag", active: false },
    { date: easter, name: "Eerste paasdag", active: true },
    { date: addDays(easter, 1), name: "Tweede paasdag", active: true },
    { date: sunday ? `${year}-04-26` : kingsDay, name: "Koningsdag", active: true },
    { date: `${year}-05-05`, name: "Bevrijdingsdag", active: false },
    { date: addDays(easter, 39), name: "Hemelvaartsdag", active: true },
    { date: addDays(easter, 49), name: "Eerste pinksterdag", active: true },
    { date: addDays(easter, 50), name: "Tweede pinksterdag", active: true },
    { date: `${year}-12-25`, name: "Eerste kerstdag", active: true },
    { date: `${year}-12-26`, name: "Tweede kerstdag", active: true },
  ];
}
