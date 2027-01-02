"use client";

import { ArrowRight, Bell, Clock, Download, FileText, ReceiptText, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PaymentStatus, RefundStatus, RideStatus, type PaymentStatusKey, type RefundStatusKey, type RideStatusKey } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { toneStyle, type Tone } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card, DetailRow, Skeleton } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";

export function RouteLabel({ from, to }: { from: string; to: string }) {
  return (
    <span>
      {from} <ArrowRight aria-hidden className="inline size-4 align-[-0.15em]" />
      <span className="sr-only">–</span> {to}
    </span>
  );
}

interface Route {
  from: string;
  to: string;
}

interface RideCardProps {
  route: Route;
  pickupAt: string;
  status: RideStatusKey;
  payment: PaymentStatusKey;
  refund?: RefundStatusKey;
  grossCents: number;
  note?: ReactNode;
  action?: ReactNode;
  /** Kartın üstünde bölüm başlığı yoksa h2 */
  heading?: "h2" | "h3";
}

export function RideCard({ route, pickupAt, status, payment, refund, grossCents, note, action, heading: Heading = "h3" }: RideCardProps) {
  const t = useTranslations("ride");
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <Heading className="text-section">{format.dateTime(pickupAt)}</Heading>
      <p>
        <RouteLabel {...route} />
      </p>
      <div className="flex flex-wrap gap-2">
        <RideStatus status={status} />
        <PaymentStatus status={payment} />
        {refund && <RefundStatus status={refund} />}
      </div>
      <p className="flex justify-between gap-4">
        <span className="text-muted">{t("fare")}</span>
        <span className="numeric font-semibold">{format.money(grossCents)}</span>
      </p>
      {note && <p className="rounded-field bg-subtle p-3">{note}</p>}
      {action}
    </Card>
  );
}

/** Tutarlar sunucudan hazır gelir; bileşen fiyat hesaplamaz. */
export type PriceState =
  | {
      status: "ready";
      metres: number;
      seconds: number;
      lines: { label: string; cents: number }[];
      totalCents: number;
      freeUntil: string;
      limitCents: number;
      minutesLeft: number;
      onContinue: () => void;
      onChangeRoute: () => void;
    }
  | { status: "expired"; onRecalculate: () => void }
  | { status: "loading" }
  | { status: "error"; onRetry: () => void; onRequestQuote: () => void };

export function PriceSummary({ route, price }: { route: Route; price: PriceState }) {
  const t = useTranslations("price");
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("title")}</h2>
      <p className="font-semibold">
        <RouteLabel {...route} />
      </p>
      <PriceBody price={price} />
    </Card>
  );
}

function ExpiryNotice({ tone, children }: { tone: "info" | "warning"; children: ReactNode }) {
  return (
    <p role="status" className={cx("flex items-center gap-2 rounded-field px-3 py-2 text-label font-semibold", toneStyle[tone].soft)}>
      <Clock aria-hidden className={cx("size-5 shrink-0", toneStyle[tone].text)} />
      {children}
    </p>
  );
}

function PriceBody({ price }: { price: PriceState }) {
  const t = useTranslations("price");
  const common = useTranslations("common");
  const format = useFormat();
  if (price.status === "loading") {
    return (
      <div role="status" className="grid gap-3">
        <Skeleton className="h-5" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-10 w-2/5" />
        <p className="text-label text-muted">{t("loading")}</p>
      </div>
    );
  }
  if (price.status === "expired") {
    return (
      <>
        <ExpiryNotice tone="warning">{t("expired")}</ExpiryNotice>
        <p>{t("expiredText")}</p>
        <Button onClick={price.onRecalculate}>{t("recalculate")}</Button>
      </>
    );
  }
  if (price.status === "error") {
    return (
      <>
        <div role="alert" className="rounded-field bg-danger-soft px-3 py-2.5">
          <p className="font-semibold">{t("error")}</p>
          <p className="text-label">{t("errorText")}</p>
        </div>
        <Button onClick={price.onRetry}>{common("retry")}</Button>
        <Button variant="secondary" onClick={price.onRequestQuote}>
          {t("askQuote")}
        </Button>
      </>
    );
  }
  const free = toLocal(price.freeUntil);
  const ending = price.minutesLeft <= 3;
  const kilometres = price.metres / 1000;
  return (
    <>
      <dl>
        <DetailRow label={t("distance")}>{common("km", { value: format.number(kilometres, Number.isInteger(kilometres) ? 0 : 1) })}</DetailRow>
        <DetailRow label={t("duration")}>{common("minutes", { value: format.number(Math.ceil(price.seconds / 60)) })}</DetailRow>
        {price.lines.map((line) => (
          <DetailRow key={line.label} label={line.label}>
            {format.money(line.cents)}
          </DetailRow>
        ))}
      </dl>
      <div>
        <p className="text-muted">{t("total")}</p>
        <p className="numeric text-heading">{format.money(price.totalCents)}</p>
      </div>
      <p className="rounded-field bg-subtle px-3 py-2.5 text-label">
        {price.limitCents > 0 ? t("cancellation", { date: format.dateLong(free.date), time: free.time, limit: format.money(price.limitCents) }) : t("cancellationFree")}
      </p>
      <ExpiryNotice tone={ending ? "warning" : "info"}>{t(ending ? "expiring" : "valid", { minutes: price.minutesLeft })}</ExpiryNotice>
      <Button variant="accent" onClick={price.onContinue}>
        {t("continue")}
      </Button>
      <Button variant="quiet" onClick={price.onChangeRoute}>
        {t("changeRoute")}
      </Button>
    </>
  );
}

interface ConfirmationPanelProps {
  tone: Extract<Tone, "warning" | "success" | "danger">;
  title: ReactNode;
  badges: ReactNode;
  rows: { label: ReactNode; value: ReactNode; strong?: boolean }[];
  next: ReactNode;
  actions: ReactNode;
}

export function ConfirmationPanel({ tone, title, badges, rows, next, actions }: ConfirmationPanelProps) {
  const t = useTranslations("ride");
  const Icon = tone === "warning" ? Clock : toneStyle[tone].icon;
  return (
    <Card className="grid gap-3 md:p-7">
      <span className={cx("flex size-12 items-center justify-center rounded-pill", toneStyle[tone].soft, toneStyle[tone].text)}>
        <Icon aria-hidden className="size-5" />
      </span>
      <h2 className="text-section md:text-heading">{title}</h2>
      <div className="flex flex-wrap gap-2">{badges}</div>
      <dl>
        {rows.map((row, index) => (
          <DetailRow key={index} label={row.label} strong={row.strong}>
            {row.value}
          </DetailRow>
        ))}
      </dl>
      <div className="rounded-field bg-subtle px-3 py-2.5">
        <p className="text-label font-semibold">{t("whatNow")}</p>
        <p>{next}</p>
      </div>
      <div className="grid gap-2 md:flex">{actions}</div>
    </Card>
  );
}

export function DocumentRow({ kind, title, detail, amount, onDownload }: { kind: "invoice" | "receipt"; title: string; detail: ReactNode; amount?: ReactNode; onDownload: () => void }) {
  const t = useTranslations("documents");
  const Icon = kind === "invoice" ? FileText : ReceiptText;
  return (
    <Card className="flex items-center gap-3 p-3">
      <Icon aria-hidden className="size-5 shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-label text-muted">{detail}</p>
      </div>
      {amount && <p className="numeric font-semibold">{amount}</p>}
      <IconButton icon={Download} label={t("download", { name: title })} onClick={onDownload} />
    </Card>
  );
}

export function NotificationItem({ title, detail, state }: { title: ReactNode; detail: ReactNode; state: "new" | "read" | "failed" }) {
  const t = useTranslations("common");
  const Icon = state === "failed" ? TriangleAlert : Bell;
  return (
    <div className={cx("flex gap-3.5 rounded-card border border-hairline p-4", state === "new" ? "bg-info-soft" : state === "failed" ? "bg-danger-soft" : "bg-surface")}>
      <Icon aria-hidden className={cx("mt-0.5 size-5 shrink-0", state === "failed" ? "text-danger" : state === "new" ? "text-info" : "text-muted")} />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-semibold">{title}</p>
        <p className="text-label text-muted">{detail}</p>
      </div>
      {state === "new" && <span className="text-label font-semibold text-info">{t("new")}</span>}
    </div>
  );
}

/** Dört bağımsız iptal tavanından biri. */
export function CancellationTierRow({ code, range, value, onChange, error, hint }: { code: string; range: string; value: string; onChange: (value: string) => void; error?: string; hint?: string }) {
  const t = useTranslations("forms");
  return (
    <Card className="grid grid-cols-1 items-center gap-3 p-4 md:grid-cols-[3rem_1fr_16rem]">
      <span className="font-semibold">{code}</span>
      <span className="numeric">{range}</span>
      <TextField label={t("maximum")} aria-label={`${code} ${t("maximum")}`} prefix="€" inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} error={error} hint={hint} />
    </Card>
  );
}
