import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { addDays, toLocal, today } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";

export function useFormat() {
  const locale = useLocale();
  return useMemo(() => createFormat(locale), [locale]);
}

/** Bugün ve dün sözle, eski günler tarihle yazılır. */
export function useRecent() {
  const t = useTranslations("common");
  const format = useFormat();
  return (instant: string) => {
    const { date, time } = toLocal(instant);
    if (date === today()) return t("todayAt", { time });
    return date === addDays(today(), -1) ? t("yesterdayAt", { time }) : format.dateTimeNumeric(instant);
  };
}
