"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { TimeOptions } from "@/components/patterns/time-picker";
import { useRideTitle } from "@/components/booking/ride-details";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Card, DetailRow, Skeleton } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { toLocal } from "@/domain/local-time";
import { momentOf } from "@/domain/moment";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { ProposalOptions } from "@/server/decisions";
import type { RequestDetail } from "@/server/requests";
import { ConflictAlert } from "./planning";
import { useSubmit } from "./use-submit";

interface Row {
  date: string;
  time: string;
  occurrence?: "first" | "second";
  price?: string;
  reason: string;
}

/** Müşterinin göreceği koşullar sunucudan gelir; ekranda hesap yapılmaz. */
export function ProposalForm({ request, today }: { request: RequestDetail; today: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const title = useRideTitle(request.rides);
  const many = request.rides.length > 1;
  const preview = useSubmit();
  const send = useSubmit();
  const [rows, setRows] = useState<Row[]>(() => request.rides.map((ride) => ({ date: toLocal(ride.pickupAt).date < today ? today : toLocal(ride.pickupAt).date, time: "", reason: "" })));
  const [message, setMessage] = useState("");
  const [options, setOptions] = useState<ProposalOptions>();
  const [asked, setAsked] = useState(false);
  const offer = options?.offer;
  const standard = (index: number) => offer?.rides[index]?.standardCents;
  const special = (index: number) => {
    const { price, reason } = rows[index]!;
    if (price === undefined) return null;
    const cents = parseMoney(price, locale);
    return cents === null || cents === undefined || cents === standard(index) ? null : { cents, reason: reason.trim() };
  };
  const wrongPrice = (index: number) => rows[index]!.price !== undefined && (parseMoney(rows[index]!.price!, locale) ?? 0) < 100;
  const moments = (list: Row[]) => list.map(({ date, time, occurrence }) => ({ date, time, occurrence }));

  const refresh = async (list: Row[]) => {
    const result = await preview.submit<ProposalOptions>({
      method: "POST",
      path: `/admin/bookings/${request.id}/proposal/options`,
      body: { rides: moments(list), prices: list.map((row, index) => (row.price !== undefined && !wrongPrice(index) && special(index) ? { cents: special(index)!.cents, reason: row.reason.trim() || "–" } : null)) },
    });
    if (result) setOptions(result);
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ilk günün boş saatleri sunucudan okunur
    void refresh(rows);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız ilk açılışta; sonrası seçimle yenilenir
  }, []);
  const change = (index: number, next: Partial<Row>, reload: boolean) => {
    const list = rows.map((row, at) => (at === index ? { ...row, ...next } : row));
    setRows(list);
    if (reload) void refresh(list);
  };
  const noReason = (index: number) => special(index) !== null && !special(index)!.reason;
  const ready = Boolean(offer?.replyMinutes) && offer!.conflicts.length === 0;
  const submit = async () => {
    setAsked(true);
    if (!ready || rows.some((_, index) => wrongPrice(index) || noReason(index))) return;
    const result = await send.submit({
      method: "POST",
      path: `/admin/bookings/${request.id}/proposal`,
      revision: request.revision,
      body: { rides: moments(rows).map((row, index) => ({ ...row, vehicleId: offer!.assignments[index]!.vehicleId, driverId: offer!.assignments[index]!.driverId })), prices: rows.map((_, index) => special(index)), message },
    });
    if (!result) return void refresh(rows);
    toast({ message: t("proposal.sent") });
    router.push(`/admin/requests/${request.id}`);
    router.refresh();
  };
  return (
    <form
      noValidate
      className="grid items-start gap-5 lg:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid min-w-0 gap-5">
        {request.rides.map((ride, index) => {
          const row = rows[index]!;
          const starts = options?.starts[index] ?? [];
          // Saatler geri alınan gecede iki kez yaşanan saatin yalnız ilki önerilir.
          const times = [...new Map(starts.map((at) => [momentOf(at).time, at] as const).reverse())].reverse();
          return (
            <div key={ride.id} className="grid gap-5">
              <Card className="grid gap-4">
                <h2 className="text-section">{many ? title(index) : t("proposal.choose")}</h2>
                <p className="text-muted">{t("proposal.askedFor", { when: format.dateTime(ride.pickupAt) })}</p>
                <TextField type="date" label={t("dateTime.date")} min={today} value={row.date} onChange={(event) => change(index, { date: event.target.value, time: "" }, Boolean(event.target.value))} />
                {options ? (
                  times.length ? (
                    <TimeOptions
                      label={t("dateTime.freeTimes")}
                      times={times.map(([time]) => ({ time }))}
                      value={row.time || undefined}
                      onChange={(time) => change(index, momentOf(times.find(([item]) => item === time)![1]), true)}
                      hint={t("proposal.included")}
                    />
                  ) : (
                    <p role="status">{t("proposal.noTimes")}</p>
                  )
                ) : (
                  <Skeleton className="h-24" />
                )}
              </Card>
              {offer && (
                <Card className="grid gap-4">
                  <h2 className="text-section">
                    {t("proposal.price")}
                    {many && ` · ${title(index)}`}
                  </h2>
                  <TextField
                    label={t("ride.fare")}
                    prefix="€"
                    inputMode="decimal"
                    value={row.price ?? moneyInput(standard(index) ?? null, locale)}
                    hint={t("proposal.priceHint")}
                    error={wrongPrice(index) ? t("proposal.priceError") : undefined}
                    onChange={(event) => change(index, { price: event.target.value }, false)}
                    onBlur={() => void refresh(rows)}
                  />
                  {special(index) && <TextField label={t("requests.priceReason")} maxLength={300} value={row.reason} error={asked && noReason(index) ? t("errors.fields.reason") : undefined} onChange={(event) => change(index, { reason: event.target.value }, false)} />}
                </Card>
              )}
            </div>
          );
        })}
        <Card>
          <TextArea label={t("proposal.message")} hint={t("proposal.messageHint")} maxLength={600} value={message} onChange={(event) => setMessage(event.target.value)} />
        </Card>
      </div>
      <Card className="grid gap-3" aria-live="polite" aria-busy={preview.pending}>
        <h2 className="text-section">{t("proposal.customerSees")}</h2>
        {preview.message && <Alert tone="danger" title={preview.message} />}
        {send.message && (send.error?.conflicts ? <ConflictAlert conflicts={send.error.conflicts} live /> : <Alert tone="danger" live title={send.message} />)}
        {offer ? (
          <>
            {offer.conflicts.length > 0 && <ConflictAlert conflicts={offer.conflicts} />}
            {offer.replyMinutes === null && (
              <Alert tone="warning" title={t("errors.NO_REPLY_TIME")}>
                {t("proposal.noReplyText")}
              </Alert>
            )}
            {offer.rides.map((ride, index) => (
              <dl key={index} className={many ? "border-b border-hairline pb-2" : undefined}>
                <DetailRow label={t("proposal.was")}>{format.dateTimeNumeric(request.rides[index]!.pickupAt)}</DetailRow>
                <DetailRow label={t("proposal.becomes")} strong>
                  {format.dateTimeNumeric(ride.pickupAt)}
                </DetailRow>
                <DetailRow label={t("proposal.price")}>{format.money(ride.grossCents)}</DetailRow>
                <DetailRow label={t("booking.freeUntil")}>{ride.limitCents ? format.dateTimeNumeric(ride.freeUntil) : t("price.cancellationFree")}</DetailRow>
                {ride.limitCents > 0 && <DetailRow label={t("booking.limit")}>{format.money(ride.limitCents)}</DetailRow>}
              </dl>
            ))}
            <dl>
              {many && <DetailRow label={t("price.total")}>{format.money(offer.totalCents)}</DetailRow>}
              {offer.replyMinutes !== null && <DetailRow label={t("proposal.reply")}>{t("proposal.minutes", { count: offer.replyMinutes })}</DetailRow>}
            </dl>
          </>
        ) : (
          <p className="text-muted">{t("proposal.pickFirst")}</p>
        )}
        <Button type="submit" variant="accent" block disabled={!ready} loading={send.pending}>
          {t("proposal.send")}
        </Button>
        <p className="text-label text-muted">{t("proposal.sendText")}</p>
      </Card>
    </form>
  );
}
