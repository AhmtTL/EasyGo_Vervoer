"use client";

import { CheckCircle2, Euro, FileText, Mail, Search, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { PaymentStatus, RefundStatus, RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { RadioCards } from "@/components/ui/choice";
import { Alert } from "@/components/ui/feedback";
import { TextArea } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { useFormat } from "@/i18n/use-format";
import type { BookingView } from "@/server/bookings";
import { BookingGate } from "./booking-gate";
import { nameIn } from "./details-form";
import { DocumentButton, useDocumentName } from "./document-button";
import { RoutePoints, useRideTitle } from "./ride-details";

type Ride = BookingView["rides"][number];
type Translate = ReturnType<typeof useTranslations<never>>;
type Format = ReturnType<typeof useFormat>;
const sum = (rides: Ride[], of: (ride: Ride) => number) => rides.reduce((total, ride) => total + of(ride), 0);
const columns = "grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";

function Steps({ title, steps }: { title: string; steps: [LucideIcon, string, string?][] }) {
  return (
    <Card className="md:p-7">
      <h2 className="text-section">{title}</h2>
      <ul className="mt-4 grid gap-4">
        {steps.map(([Icon, name, text]) => (
          <li key={name} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block font-semibold">{name}</span>
              {text && <span className="block wrap-anywhere text-muted">{text}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** İptal edilmiş yolculuğu olan başvurunun başlığı. */
export function cancelledHeading(t: Translate, format: Format, booking: BookingView, title: (index: number) => string): { title: string; text: string } {
  const rides = booking.rides.filter((ride) => ride.cancellation);
  const items = rides.map((ride) => ride.cancellation!);
  const first = items[0]!;
  const whole = booking.rides.every((ride) => ride.status === "CANCELLED");
  const back = items.reduce((total, item) => total + (item.dueCents ?? 0), 0);
  const paid = items.reduce((total, item) => total + item.paidCents, 0);
  const name = title(booking.rides.indexOf(rides[0]!)).toLowerCase();
  if (items.some((item) => item.decision === "REVIEW"))
    return { title: whole ? t("cancel.done.title") : t("cancel.done.partTitle", { name }), text: whole ? t("cancel.late.received", { when: format.dateTime(first.receivedAt) }) : t("cancel.done.partReview") };
  if (items.some((item) => item.decision === "CHARGED")) return { title: t("cancel.decision.title"), text: paid > 0 ? t("cancel.decision.partial", { amount: format.money(back), paid: format.money(paid) }) : t("cancel.decision.unpaid") };
  if (items.some((item) => item.decision === "WAIVED")) return { title: t(back > 0 ? "cancel.decision.full" : "cancel.decision.nothing"), text: t("cancel.decision.noLoss") };
  const by = first.initiator === "COMPANY" ? "cancel.done.byUs" : "cancel.done.onTime";
  return { title: whole ? t("cancel.done.title") : t("cancel.done.partTitle", { name }), text: [t(by), back > 0 ? t("cancel.done.back", { amount: format.money(back) }) : t("cancel.done.payNothing")].join(" ") };
}

/** Başvuru sayfasında iptalin sonucu: hesap, gerekçe, düzeltme belgesi ve itiraz. */
export function CancellationCards({ booking, token, title }: { booking: BookingView; token: string; title: (index: number) => string }) {
  const t = useTranslations();
  const format = useFormat();
  const nameOf = useDocumentName();
  const corrections = booking.documents.filter((item) => item.type === "CREDIT_NOTE");
  const waiting = booking.rides.some((ride) => ride.cancellation?.decision === "REVIEW");
  return (
    <>
      {booking.rides.map((ride, index) => {
        const item = ride.cancellation;
        if (!item) return null;
        const decided = item.decision === "CHARGED" || item.decision === "WAIVED";
        return (
          <Card key={ride.id} className="grid gap-4 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-section">
                {t(decided ? "cancel.calculationTitle" : "cancel.yourRefund")}
                {booking.rides.length > 1 && ` · ${title(index)}`}
              </h2>
              {item.refund && <RefundStatus status={item.refund} />}
            </div>
            <dl>
              <DetailRow label={t("cancel.receivedAt")}>{format.dateTime(item.receivedAt)}</DetailRow>
              <DetailRow label={t("cancel.paid")}>{format.money(item.paidCents)}</DetailRow>
              {item.decision === "REVIEW" && <DetailRow label={t(item.paidCents ? "cancel.minimum" : "cancel.maximum")}>{format.money(item.paidCents ? Math.max(0, item.paidCents - item.limitCents) : item.limitCents)}</DetailRow>}
              {decided && (
                <>
                  <DetailRow label={t("cancel.seen")}>{format.money(item.limitCents)}</DetailRow>
                  <DetailRow label={t("cancel.loss")}>{format.money(item.netLossCents ?? 0)}</DetailRow>
                  <DetailRow label={t("cancel.fee")}>{format.money(item.feeCents ?? 0)}</DetailRow>
                </>
              )}
              {item.dueCents !== null && item.paidCents > 0 && (
                <DetailRow label={t("cancel.back")} total>
                  {format.money(item.dueCents)}
                </DetailRow>
              )}
            </dl>
            {decided && item.reason && (
              <div>
                <h3 className="font-semibold">{t("cancel.explanation")}</h3>
                <p className="whitespace-pre-line wrap-anywhere">{item.reason}</p>
              </div>
            )}
            {item.dispute && (
              <Alert tone={item.dispute.status === "UPHELD" ? "success" : "info"} title={t(`cancel.dispute.states.${item.dispute.status}`)}>
                {item.dispute.resolution ?? t("cancel.dispute.sentText")}
              </Alert>
            )}
            {item.decision === "CHARGED" && !item.dispute && (
              <div>
                <ButtonLink href={`/aanvraag/bezwaar#${token}`} variant="secondary">
                  {t("cancel.dispute.action")}
                </ButtonLink>
              </div>
            )}
          </Card>
        );
      })}
      {waiting ? (
        <Steps title={t("booking.next.title")} steps={[[Mail, t("cancel.next.decision"), t("cancel.next.decisionText")]]} />
      ) : (
        booking.rides.some((ride) => ride.cancellation?.dueCents && ["requested", "pending"].includes(ride.cancellation.refund ?? "")) && (
          <Steps
            title={t("booking.next.title")}
            steps={[
              [Euro, t("cancel.next.money"), t(booking.paymentChoice === "ONLINE" ? "cancel.next.moneyText" : "cancel.next.moneyBank")],
              [FileText, t("cancel.next.credit"), t("cancel.next.creditText")],
            ]}
          />
        )
      )}
      {corrections.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {corrections.map((item) => (
            <DocumentButton key={item.id} document={item} token={token} name={nameOf(item)} />
          ))}
        </div>
      )}
    </>
  );
}

const BOTH = "both";

/** Misafirin iptal akışı. Ücretsiz süre ve tutarlar sunucudan gelir; süre araya dolarsa koşul yeniden gösterilir. */
export function CancelPage({ popular }: { popular: PlaceOption[] }) {
  return <BookingGate>{(booking, token, onChange) => <CancelFlow booking={booking} token={token} popular={popular} onChange={onChange} />}</BookingGate>;
}

function CancelFlow({ booking, token, popular, onChange }: { booking: BookingView; token: string; popular: PlaceOption[]; onChange: (booking: BookingView) => void }) {
  const t = useTranslations();
  const format = useFormat();
  const title = useRideTitle(booking.rides);
  const open = booking.rides.filter((ride) => ride.cancellable);
  const many = booking.rides.length > 1;
  const [choice, setChoice] = useState<string>();
  const [done, setDone] = useState<string[]>();
  const [moved, setMoved] = useState(false);
  const { submit, pending, message, error } = useSubmit();
  const picked = open.length === 1 ? open : choice === BOTH ? open : open.filter((ride) => ride.id === choice);
  const names = (ride: Ride) => title(booking.rides.indexOf(ride));

  if (done) {
    const rides = booking.rides.filter((ride) => done.includes(ride.id));
    return <CancelDone booking={booking} rides={rides} token={token} />;
  }
  if (!open.length) {
    return (
      <div className="max-w-xl">
        <h1 className="text-display-mobile md:text-heading">{t("cancel.closed.title")}</h1>
        <p className="mt-3 mb-5 text-muted">{t("cancel.closed.text")}</p>
        <div className="grid gap-3 md:flex">
          <ButtonLink href={`/aanvraag#${token}`}>{t("booking.viewMine")}</ButtonLink>
          <ButtonLink href="/contact" variant="secondary">
            {t("common.contact")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  const free = picked.length > 0 && picked.every((ride) => ride.free);
  const paid = sum(picked, (ride) => ride.paidCents);
  const limit = sum(picked, (ride) => (ride.free ? 0 : ride.limitCents));
  const late = picked.find((ride) => !ride.free);
  const deadline = picked.map((ride) => ride.freeUntil).sort()[0];
  const label = picked.length > 1 ? t("cancel.both") : many && picked[0] ? names(picked[0]) : t("trip.out");
  const cancel = async () => {
    const result = await submit<BookingView>({ method: "POST", path: "/rides/cancel", body: { token, rideIds: picked.map((ride) => ride.id), free } });
    if (result) {
      onChange(result);
      return setDone(picked.map((ride) => ride.id));
    }
    // Süre tam onay sırasında dolduysa veya yolculuk değiştiyse güncel koşul okunur.
    const response = await fetch("/api/v1/bookings/view", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => undefined);
    if (response?.ok) {
      setMoved(true);
      onChange((await response.json()) as BookingView);
    }
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <RideStatus status="confirmed" />
        {booking.payment.state !== "notDue" && <PaymentStatus status={booking.payment.state} />}
      </div>
      <h1 className="mt-2 text-display-mobile md:text-heading">{t(many ? "cancel.which" : "cancel.title")}</h1>
      <p className="mt-1 mb-6 text-muted">{many ? t("cancel.otherStays") : free ? t("cancel.free.intro") : t("cancel.late.intro", { time: format.time(open[0]!.freeUntil) })}</p>
      <div className={columns}>
        <div className="grid gap-4">
          {message && <Alert tone={error?.code === "TERMS_MOVED" && moved ? "warning" : "danger"} live title={message} />}
          {open.length > 1 && (
            <RadioCards
              legend={t("cancel.which")}
              hideLegend
              value={choice}
              onChange={setChoice}
              options={[
                ...open.map((ride) => ({ value: ride.id, label: names(ride), hint: `${format.dateTime(ride.pickupAt)}, ${format.money(ride.grossCents)}` })),
                { value: BOTH, label: t("cancel.both"), hint: t("cancel.together", { amount: format.money(sum(open, (ride) => ride.grossCents)) }) },
              ]}
            />
          )}
          {picked.length > 0 && (
            <>
              {free ? (
                <Alert tone="success" title={paid > 0 && picked.length === 1 && !many ? t("cancel.free.back", { amount: format.money(paid) }) : t("cancel.free.title", { name: label.toLowerCase() })}>
                  {picked.some((ride) => ride.limitCents > 0) ? t("cancel.free.until", { when: format.dateTime(deadline!) }) : t("price.cancellationFree")} {paid > 0 ? many && t("cancel.done.back", { amount: format.money(paid) }) : t("cancel.done.payNothing")}
                </Alert>
              ) : (
                <Alert tone="warning" title={t("cancel.late.maximum", { amount: format.money(limit) })}>
                  {t(paid > 0 ? "cancel.late.text" : "cancel.late.textUnpaid")} {many && late && t("cancel.late.since", { when: format.dateTime(late.freeUntil) })}
                </Alert>
              )}
              {!free && (
                <Steps
                  title={t("cancel.late.what")}
                  steps={[
                    [CheckCircle2, t("cancel.late.now")],
                    [Search, t("cancel.late.check")],
                    [Mail, t("cancel.late.mail")],
                  ]}
                />
              )}
              <div className="grid gap-3 md:flex">
                <Button variant="danger" loading={pending} onClick={() => void cancel()}>
                  {free ? (many ? t("cancel.action", { name: label }) : t("cancel.title")) : t("cancel.late.action")}
                </Button>
                <ButtonLink href={`/aanvraag#${token}`} variant="secondary">
                  {t(many ? "common.back" : "cancel.keep")}
                </ButtonLink>
              </div>
            </>
          )}
        </div>
        <Side booking={booking} nameOf={nameIn(popular)} title={title} />
      </div>
    </>
  );
}

function Side({ booking, nameOf, title }: { booking: BookingView; nameOf: (point: Ride["points"][number]) => string; title: (index: number) => string }) {
  const t = useTranslations();
  const format = useFormat();
  const [only] = booking.rides;
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">{t(booking.rides.length > 1 ? "booking.summary" : "trip.out")}</h2>
      {booking.rides.length === 1 && <RoutePoints ride={only!} nameOf={nameOf} />}
      <dl>
        <DetailRow label={t("ride.reference")}>{booking.ref}</DetailRow>
        {booking.rides.length === 1 ? (
          <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(only!.pickupAt)}</DetailRow>
        ) : (
          booking.rides.map((ride, index) => (
            <DetailRow key={ride.id} label={title(index)}>
              {format.money(ride.grossCents)}
            </DetailRow>
          ))
        )}
        <DetailRow label={t("price.total")} total>
          {format.money(booking.totalCents)}
        </DetailRow>
      </dl>
    </Card>
  );
}

function CancelDone({ booking, rides, token }: { booking: BookingView; rides: Ride[]; token: string }) {
  const t = useTranslations();
  const format = useFormat();
  const items = rides.map((ride) => ride.cancellation!);
  const review = items.find((item) => item.decision === "REVIEW");
  const back = items.reduce((total, item) => total + (item.dueCents ?? 0), 0);
  const paid = items.reduce((total, item) => total + item.paidCents, 0);
  const refund = items.find((item) => item.refund)?.refund;
  return (
    <div className="max-w-2xl">
      <div role="status">
        <div className="flex flex-wrap gap-2">
          <RideStatus status="cancelled" />
          {refund && <RefundStatus status={refund} />}
        </div>
        <h1 className="mt-2 text-display-mobile md:text-heading">{t(rides.length > 1 ? "cancel.done.titleMany" : "cancel.done.title")}</h1>
        <p className="mt-1 mb-6 text-muted">{review ? t("cancel.late.received", { when: format.dateTime(review.receivedAt) }) : back > 0 ? t("cancel.done.onItsWay", { amount: format.money(back) }) : t("cancel.done.payNothing")}</p>
      </div>
      <div className="grid gap-4">
        {review ? (
          <Card className="grid gap-3 md:p-7">
            <h2 className="text-section">{t(paid > 0 ? "cancel.yourRefund" : "cancel.calculationTitle")}</h2>
            <dl>
              <DetailRow label={t("cancel.paid")}>{format.money(paid)}</DetailRow>
              {paid > 0 ? (
                <DetailRow label={t("cancel.minimum")} strong>
                  {format.money(items.reduce((total, item) => total + (item.dueCents ?? Math.max(0, item.paidCents - item.limitCents)), 0))}
                </DetailRow>
              ) : (
                <DetailRow label={t("cancel.maximum")} strong>
                  {format.money(items.reduce((total, item) => total + (item.decision === "REVIEW" ? item.limitCents : 0), 0))}
                </DetailRow>
              )}
            </dl>
            <p className="text-muted">{t("cancel.late.decision")}</p>
          </Card>
        ) : (
          <Steps title={t("booking.next.title")} steps={[[Mail, t(back > 0 ? "cancel.done.mail" : "cancel.done.mailNothing"), t("cancel.done.to", { email: booking.email })]]} />
        )}
        <div className="grid gap-3 md:flex">
          {review ? (
            <ButtonLink href="/contact" variant="secondary">
              {t("common.contact")}
            </ButtonLink>
          ) : (
            <ButtonLink href="/reserveren" variant="accent">
              {t("booking.planNew")}
            </ButtonLink>
          )}
          <ButtonLink href={`/aanvraag#${token}`} variant="secondary">
            {t("booking.viewMine")}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

/** Yalnız kesinti yapılan karara itiraz edilebilir. */
export function DisputePage() {
  return <BookingGate>{(booking, token, onChange) => <DisputeForm booking={booking} token={token} onChange={onChange} />}</BookingGate>;
}

function DisputeForm({ booking, token, onChange }: { booking: BookingView; token: string; onChange: (booking: BookingView) => void }) {
  const t = useTranslations();
  const format = useFormat();
  const title = useRideTitle(booking.rides);
  const open = booking.rides.filter((ride) => ride.cancellation?.decision === "CHARGED" && !ride.cancellation.dispute);
  const [rideId, setRideId] = useState(open[0]?.id);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [sent, setSent] = useState(false);
  const { submit, pending, message, error, fieldError } = useSubmit();
  if (sent || !open.length) {
    return (
      <div className="max-w-xl">
        <div role={sent ? "status" : undefined}>
          <h1 className="text-display-mobile md:text-heading">{t(sent ? "cancel.dispute.sent" : "cancel.dispute.none")}</h1>
          <p className="mt-3 mb-5 text-muted">{t(sent ? "cancel.dispute.sentText" : "cancel.dispute.noneText")}</p>
        </div>
        <Card className="mb-5">
          <dl>
            <DetailRow label={t("ride.reference")}>{booking.ref}</DetailRow>
          </dl>
        </Card>
        <div className="grid gap-3 md:flex">
          <ButtonLink href="/">{t("states.notFound.action")}</ButtonLink>
          <ButtonLink href={`/aanvraag#${token}`} variant="secondary">
            {t("booking.viewMine")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <>
      <h1 className="text-display-mobile md:text-heading">{t("cancel.dispute.action")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("cancel.dispute.intro")}</p>
      <div className={columns}>
        <form
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            setChecked(true);
            if (!text.trim()) return;
            const result = await submit<BookingView>({ method: "POST", path: "/rides/dispute", body: { token, rideId, message: text } });
            if (!result) return;
            setSent(true);
            onChange(result);
          }}
        >
          <Card className="grid gap-4 md:p-7">
            {message && !error?.field && <Alert tone="danger" live title={message} />}
            <dl>
              <DetailRow label={t("ride.reference")}>{booking.ref}</DetailRow>
            </dl>
            {open.length > 1 && <RadioCards legend={t("finance.take.which")} value={rideId} onChange={setRideId} options={open.map((ride) => ({ value: ride.id, label: title(booking.rides.indexOf(ride)), hint: format.dateTime(ride.pickupAt) }))} />}
            <TextArea label={t("cancel.dispute.why")} hint={t("cancel.dispute.hint")} rows={6} maxLength={4000} value={text} onChange={(event) => setText(event.target.value)} error={fieldError("message") ?? (checked && !text.trim() ? t("errors.fields.dispute") : undefined)} />
            <div>
              <Button type="submit" loading={pending}>
                {t("cancel.dispute.send")}
              </Button>
            </div>
          </Card>
        </form>
        <Steps
          title={t("cancel.dispute.after")}
          steps={[
            [Mail, t("cancel.dispute.step1"), booking.email],
            [Search, t("cancel.dispute.step2"), t("cancel.dispute.step2Text")],
            [FileText, t("cancel.dispute.step3"), t("cancel.dispute.scheme")],
          ]}
        />
      </div>
    </>
  );
}

