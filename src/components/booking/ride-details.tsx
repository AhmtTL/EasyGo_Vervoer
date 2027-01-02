"use client";

import { Flag, MapPin, MoreHorizontal, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { DetailRow } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";
import type { RideView } from "@/server/trips";

type NameOf = (point: RideView["points"][number]) => string;

export function useRideTitle(rides: RideView[]) {
  const t = useTranslations("trip");
  return (index: number) => {
    const { kind } = rides[index]!;
    if (kind === "RETURN") return t("return");
    if (kind === "EXTRA") return t("extra", { number: rides.slice(0, index + 1).filter((ride) => ride.kind === "EXTRA").length });
    return rides.length > 1 ? t("outward") : t("out");
  };
}

/** Alış, sıralı duraklar ve varış. */
export function RoutePoints({ ride, nameOf }: { ride: RideView; nameOf: NameOf }) {
  const t = useTranslations();
  const last = ride.points.length - 1;
  return (
    <ol className="grid gap-2">
      {ride.points.map((point, index) => {
        const Icon: LucideIcon = index === 0 ? MapPin : index === last ? Flag : MoreHorizontal;
        const name = nameOf(point);
        return (
          <li key={index} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block text-label text-muted">{t(index === 0 ? "ride.pickup" : index === last ? "address.destination" : "address.stop")}</span>
              <span className="block font-semibold">{name}</span>
              {point.address && point.address !== name && <span className="block text-label text-muted">{point.address}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Kontrol adımı: süre, mesafe ve iptal koşulu her yolculukta ayrı yazılır. */
export function RideFacts({ ride }: { ride: RideView }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <dl>
      <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(ride.pickupAt)}</DetailRow>
      {ride.targetArrivalAt && <DetailRow label={t("booking.atAirport")}>{format.dateTime(ride.targetArrivalAt)}</DetailRow>}
      <DetailRow label={t("forms.passengers")}>{ride.passengers}</DetailRow>
      <DetailRow label={t("price.distance")}>{t("common.km", { value: format.number(ride.metres / 1000, ride.metres % 1000 ? 1 : 0) })}</DetailRow>
      <DetailRow label={t("price.duration")}>{t("common.minutes", { value: Math.round(ride.seconds / 60) })}</DetailRow>
      {ride.limitCents > 0 ? (
        <>
          <DetailRow label={t("booking.freeUntil")}>{format.dateTime(ride.freeUntil)}</DetailRow>
          <DetailRow label={t("booking.limit")}>{format.money(ride.limitCents)}</DetailRow>
        </>
      ) : (
        <DetailRow label={t("booking.cancelling")}>{t("price.cancellationFree")}</DetailRow>
      )}
      <DetailRow label={t("booking.price")} strong>
        {format.money(ride.grossCents)}
      </DetailRow>
    </dl>
  );
}
