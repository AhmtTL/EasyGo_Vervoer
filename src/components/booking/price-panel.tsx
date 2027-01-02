"use client";

import { Check, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { SubmitError } from "@/components/admin/use-submit";
import { RouteLabel } from "@/components/patterns/ride";
import { Button, ButtonLink } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow, Skeleton } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { RideView } from "@/server/trips";
import { useMinutesLeft, type OpenQuote } from "./draft";

/** Teklif isteği formu; taslaktaki rotayı gösterir. */
export const QUOTE_REQUEST = "/reserveren/offerte";

interface PricePanelProps {
  quote?: OpenQuote;
  pending: boolean;
  error?: SubmitError;
  onCalculate: () => void;
  nameOf: (point: RideView["points"][number]) => string;
}

export function PricePanel({ quote, pending, error, onCalculate, nameOf }: PricePanelProps) {
  const t = useTranslations();
  if (!quote && !pending && !error) {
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
      {pending ? (
        <div role="status" className="grid gap-3">
          <Skeleton className="h-4" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-9 w-2/5" />
          <p className="text-muted">{t("price.loading")}</p>
        </div>
      ) : quote ? (
        <Result quote={quote} onCalculate={onCalculate} nameOf={nameOf} />
      ) : (
        <>
          <Alert tone="danger" live title={error!.code === "ROUTE_NOT_FOUND" ? t("errors.ROUTE_NOT_FOUND") : error!.code === "OFFLINE" ? t("errors.OFFLINE") : error!.code === "RATE_LIMITED" ? t("errors.RATE_LIMITED") : t("price.error")}>
            {t("price.errorText")}
          </Alert>
          <Button block onClick={onCalculate}>
            {t("common.retry")}
          </Button>
          <ButtonLink href={QUOTE_REQUEST} variant="secondary" block>
            {t("price.askQuote")}
          </ButtonLink>
        </>
      )}
    </Card>
  );
}

/** Kalan süre. Son iki dakikada uyarıya döner. */
export function Validity({ quote }: { quote: OpenQuote }) {
  const t = useTranslations("price");
  const minutes = useMinutesLeft(quote.until);
  if (minutes > 2) return <p className="text-label text-muted">{t("valid", { minutes })}</p>;
  return (
    <p className="flex items-center gap-2 rounded-field bg-warning-soft px-3 py-2 text-label font-semibold">
      <Clock aria-hidden className="size-5 shrink-0 text-warning" />
      {minutes ? t("expiring", { minutes }) : t("expired")}
    </p>
  );
}

export function CancellationTerms({ ride, className }: { ride: RideView; className?: string }) {
  const t = useTranslations("price");
  const format = useFormat();
  const free = toLocal(ride.freeUntil);
  return <p className={cx("rounded-field bg-subtle px-3 py-2.5 text-label", className)}>{ride.limitCents > 0 ? t("cancellation", { date: format.dateLong(free.date), time: free.time, limit: format.money(ride.limitCents) }) : t("cancellationFree")}</p>;
}

function Result({ quote, onCalculate, nameOf }: { quote: OpenQuote; onCalculate: () => void; nameOf: PricePanelProps["nameOf"] }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const expired = useMinutesLeft(quote.until) === 0;
  const km = (metres: number) => format.number(metres / 1000, metres % 1000 ? 1 : 0);
  if (expired) {
    return (
      <>
        <Validity quote={quote} />
        <p>{t("price.expiredText")}</p>
        <Button block onClick={onCalculate}>
          {t("price.recalculate")}
        </Button>
      </>
    );
  }
  return (
    <div className="grid gap-4">
      {/* Yalnız sonuç duyurulur; geri sayım her dakika okunmaz. */}
      <div role="status" className="grid gap-4">
        {quote.rides.map((ride, index) => {
          const stops = ride.points.length - 2;
          return (
            <div key={index} className="grid gap-2 border-b border-hairline pb-4">
              <div>
                <p className="font-semibold">
                  <RouteLabel from={nameOf(ride.points[0]!)} to={nameOf(ride.points.at(-1)!)} />
                </p>
                <p className="text-label text-muted">{format.dateTime(ride.pickupAt)}</p>
              </div>
              <dl>
                <DetailRow label={stops ? t("trip.withStops", { count: stops }) : t("price.distance")}>{t("common.km", { value: km(ride.metres) })}</DetailRow>
                <DetailRow label={t("price.duration")}>{t("common.minutes", { value: Math.round(ride.seconds / 60) })}</DetailRow>
                <DetailRow label={ride.fixed ? t("trip.fixed") : ride.minimumApplied ? t("trip.minimum") : ride.grossCents * 1000 === ride.metres * ride.perKmCents ? t("price.perKm", { km: km(ride.metres), rate: format.money(ride.perKmCents) }) : t("trip.fare")}>{format.money(ride.grossCents)}</DetailRow>
              </dl>
              <CancellationTerms ride={ride} />
            </div>
          );
        })}
        <div>
          <p className="text-muted">{t("price.total")}</p>
          <p className="numeric text-heading">{format.money(quote.totalCents)}</p>
        </div>
      </div>
      <Validity quote={quote} />
      {quote.rides.some((ride) => ride.kind === "RETURN") && <p className="text-label text-muted">{t("booking.noWaiting")}</p>}
      <Button variant="accent" block onClick={() => router.push("/reserveren/gegevens")}>
        {t("price.continue")}
      </Button>
      <p className="text-label text-muted">{t("trip.notBinding")}</p>
      {quote.attribution && <p className="text-label text-muted">{t("trip.attribution")}</p>}
    </div>
  );
}
