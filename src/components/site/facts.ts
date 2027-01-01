import { getLocale, getTranslations } from "next-intl/server";
import { cache } from "react";
import { priceRide } from "@/domain/pricing";
import { createFormat } from "@/i18n/format";
import { currentPolicy } from "@/server/cancellation-policy";
import { getDb } from "@/server/db";
import { currentOperation, listAreas } from "@/server/operations";
import { tariffAt } from "@/server/pricing";

/** Sitedeki her tutar ve süre yürürlükteki ayarlardan okunur; metinde sabit sayı yoktur. */
export const siteFacts = cache(async () => {
  const db = getDb();
  const now = new Date();
  const [locale, t, { tariff }, { policy }, operation, areas] = await Promise.all([getLocale(), getTranslations("site"), tariffAt(db, now), currentPolicy(db), currentOperation(db), listAreas(db)]);
  const format = createFormat(locale);
  const duration = (minutes: number) => (minutes % 60 ? t("minutes", { count: minutes }) : t("hours", { count: minutes / 60 }));
  const base = areas.find((area) => area.isBase);
  // Örnekler hafta içi öğlene göre hesaplanır; gece ve hafta sonu katsayısı girmez.
  const weekday = new Date(now);
  weekday.setUTCHours(11, 0, 0, 0);
  while ([0, 6].includes(weekday.getUTCDay())) weekday.setUTCDate(weekday.getUTCDate() + 1);
  const price = (km: number, minutes: number, { inside = false, stops = 0, isReturn = false } = {}) =>
    priceRide(tariff, {
      metres: km * 1000,
      seconds: minutes * 60,
      pickupAt: weekday.toISOString(),
      extraStops: stops,
      isReturn,
      originAreaIds: base ? [base.id] : [],
      destinationAreaIds: inside && base ? [base.id] : [],
    });
  const inside = price(5, 10, { inside: true });
  return {
    t,
    format,
    tariff,
    policy,
    operation,
    base: base?.name ?? "Baarn",
    areas: areas.filter((area) => area.active).map((area) => area.name),
    free: duration(policy.freeMinutes),
    notice: duration(operation.minimumNoticeMinutes),
    price,
    insideCents: inside.source === "FIXED" ? inside.grossCents : null,
    extras: tariff.startEnabled || tariff.perMinuteEnabled || tariff.perStopEnabled || tariff.nightEnabled || tariff.weekendEnabled || tariff.holidayEnabled || tariff.outOfRegionEnabled || tariff.emptyDriveEnabled,
  };
});
export type SiteFacts = Awaited<ReturnType<typeof siteFacts>>;
