"use client";

import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/feedback";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { RideView } from "@/server/trips";

/** Alış ve varış birlikte söylenir; alış bir önceki güne düşüyorsa uyarı olur. */
export function ArrivalNotice({ ride }: { ride: RideView }) {
  const t = useTranslations("booking");
  const format = useFormat();
  if (!ride.targetArrivalAt) return null;
  const dayBefore = toLocal(ride.pickupAt).date < toLocal(ride.targetArrivalAt).date;
  return (
    <Alert tone={dayBefore ? "warning" : "info"} title={dayBefore ? t("dayBefore") : t("pickupAt", { when: format.dateTime(ride.pickupAt) })}>
      {t("arrivalText", { pickup: format.dateTime(ride.pickupAt), arrival: format.dateTime(ride.targetArrivalAt), minutes: Math.round(ride.seconds / 60), margin: ride.marginMinutes })}
    </Alert>
  );
}
