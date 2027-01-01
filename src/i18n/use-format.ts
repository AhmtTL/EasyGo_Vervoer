import { useLocale } from "next-intl";
import { useMemo } from "react";
import { createFormat } from "@/i18n/format";

export function useFormat() {
  const locale = useLocale();
  return useMemo(() => createFormat(locale), [locale]);
}
