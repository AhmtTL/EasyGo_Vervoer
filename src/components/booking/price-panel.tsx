"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow, Skeleton } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";
import type { TripPreview } from "@/server/trips";

export type PricePanelState = { status: "idle" } | { status: "loading" } | { status: "error"; code?: string } | { status: "ready"; preview: TripPreview & { attribution: boolean } };

export function PricePanel({ state, onRetry, quoteHref }: { state: PricePanelState; onRetry: () => void; quoteHref: string }) {
  const t = useTranslations();
  if (state.status === "idle") {
    return (
      <Card>
        <h2 className="text-section">{t("trip.promise")}</h2>
        <ul className="mt-3 grid gap-2">
          {(["promise1", "promise2", "promise3"] as const).map((key) => (
            <li key={key} className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
              {t(`trip.${key}`)}
            </li>
          ))}
        </ul>
      </Card>
    );
  }
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">{t("price.title")}</h2>
      {state.status === "loading" ? (
        <div role="status" className="grid gap-3">
          <Skeleton className="h-4" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-9 w-2/5" />
          <p className="text-muted">{t("price.loading")}</p>
        </div>
      ) : state.status === "error" ? (
        <>
          <Alert tone="danger" live title={state.code === "ROUTE_NOT_FOUND" ? t("errors.ROUTE_NOT_FOUND") : state.code === "OFFLINE" ? t("errors.OFFLINE") : t("price.error")}>
            {t("price.errorText")}
          </Alert>
          <Button block onClick={onRetry}>
            {t("common.retry")}
          </Button>
          <ButtonLink href={quoteHref} variant="secondary" block>
            {t("price.askQuote")}
          </ButtonLink>
        </>
      ) : (
        <Result preview={state.preview} quoteHref={quoteHref} />
      )}
    </Card>
  );
}

function Result({ preview, quoteHref }: { preview: TripPreview & { attribution: boolean }; quoteHref: string }) {
  const t = useTranslations();
  const format = useFormat();
  const km = (metres: number) => format.number(metres / 1000, metres % 1000 ? 1 : 0);
  return (
    <div role="status" className="grid gap-4">
      {preview.rides.map((ride, index) => (
        <div key={index} className="border-b border-hairline pb-3">
          <p className="font-semibold">
            <RouteLabel from={ride.from} to={ride.to} />
          </p>
          <p className="text-label text-muted">{format.dateTime(ride.pickupAt)}</p>
          <dl className="mt-1">
            <DetailRow label={ride.stops ? t("trip.withStops", { count: ride.stops }) : t("price.distance")}>{t("common.km", { value: km(ride.metres) })}</DetailRow>
            <DetailRow label={t("price.duration")}>{t("common.minutes", { value: Math.round(ride.seconds / 60) })}</DetailRow>
            <DetailRow label={ride.fixed ? t("trip.fixed") : ride.minimumApplied ? t("trip.minimum") : ride.grossCents * 1000 === ride.metres * ride.perKmCents ? t("price.perKm", { km: km(ride.metres), rate: format.money(ride.perKmCents) }) : t("trip.fare")}>{format.money(ride.grossCents)}</DetailRow>
          </dl>
        </div>
      ))}
      <div>
        <p className="text-muted">{t("price.total")}</p>
        <p className="numeric text-heading">{format.money(preview.totalCents)}</p>
      </div>
      <p className="text-label text-muted">{t("trip.notBinding")}</p>
      <Alert title={t("trip.sendMessage")}>{t("trip.requestSoon")}</Alert>
      <ButtonLink href={quoteHref} variant="accent" block>
        {t("trip.sendMessage")}
      </ButtonLink>
      {preview.attribution && <p className="text-label text-muted">{t("trip.attribution")}</p>}
    </div>
  );
}
