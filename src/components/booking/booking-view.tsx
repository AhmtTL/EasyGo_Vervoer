"use client";

import { CalendarDays, CarFront, Euro, Mail, Phone, Search, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { PaymentStatus, RideStatus, type RideStatusKey } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow, SkeletonCard } from "@/components/ui/surface";
import { paymentLabel, type RejectionReason } from "@/domain/contact";
import { useFormat } from "@/i18n/use-format";
import type { BookingView as Booking } from "@/server/bookings";
import { ArrivalNotice } from "./airport";
import { nameIn } from "./details-form";
import { DocumentButton, useDocumentName } from "./document-button";
import { clearDraft, newPoint, newRide, saveRides } from "./draft";
import { ProposalChoice } from "./proposal-choice";
import { RoutePoints, useRideTitle } from "./ride-details";

const statuses: Record<Booking["status"], RideStatusKey> = {
  PENDING: "pending",
  ALTERNATIVE_PROPOSED: "proposed",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
  DECLINED: "withdrawn",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  WITHDRAWN: "withdrawn",
};

type State = { status: "loading" } | { status: "ready"; booking: Booking } | { status: "failed"; code: string };

/** Misafirin kişisel bağlantısı. Anahtar adresin # bölümündedir; sayfayı açmak hiçbir şeyi değiştirmez. */
export function BookingView({ popular, received }: { popular: PlaceOption[]; received?: boolean }) {
  const t = useTranslations();
  const [state, setState] = useState<State>({ status: "loading" });
  const [token, setToken] = useState("");
  const load = useCallback(async () => {
    const key = window.location.hash.slice(1);
    setToken(key);
    setState({ status: "loading" });
    if (key.length < 20) return setState({ status: "failed", code: "LINK_UNKNOWN" });
    try {
      const response = await fetch("/api/v1/bookings/view", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: key }) });
      const body = (await response.json()) as Booking & { error?: { code: string } };
      setState(response.ok ? { status: "ready", booking: body } : { status: "failed", code: body.error?.code ?? "UNEXPECTED" });
    } catch {
      setState({ status: "failed", code: "OFFLINE" });
    }
  }, []);
  useEffect(() => {
    // Talep ulaştı; yolculuk ve iletişim bilgisi sekmede tutulmaz.
    if (received) clearDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- anahtar yalnız tarayıcıda okunabilir
    void load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [load, received]);

  if (state.status === "loading") {
    return (
      <div role="status">
        <h1 className="mb-5 text-display-mobile md:text-heading">{t("booking.loading")}</h1>
        <SkeletonCard />
      </div>
    );
  }
  if (state.status === "failed") {
    const known = state.code === "LINK_EXPIRED" ? "expired" : state.code === "LINK_UNKNOWN" || state.code === "INVALID_INPUT" ? "unknown" : undefined;
    return (
      <div className="max-w-xl">
        <h1 className="text-display-mobile md:text-heading">{known ? t(`booking.link.${known}.title`) : t("states.error.title")}</h1>
        <p className="mt-3 mb-5 text-muted">{known ? t(`booking.link.${known}.text`) : t(state.code === "OFFLINE" ? "errors.OFFLINE" : state.code === "RATE_LIMITED" ? "errors.RATE_LIMITED" : "errors.UNEXPECTED")}</p>
        <div className="grid gap-3 md:flex">
          {known ? <ButtonLink href="/aanvraag/link">{t("booking.newLink")}</ButtonLink> : <Button onClick={() => void load()}>{t("common.retry")}</Button>}
          <ButtonLink href="/contact" variant="secondary">
            {t("common.contact")}
          </ButtonLink>
        </div>
      </div>
    );
  }
  return <Loaded booking={state.booking} token={token} received={received} popular={popular} onChange={(booking) => setState({ status: "ready", booking })} />;
}

function Loaded({ booking, token, received, popular, onChange }: { booking: Booking; token: string; received?: boolean; popular: PlaceOption[]; onChange: (booking: Booking) => void }) {
  const t = useTranslations();
  const format = useFormat();
  const title = useRideTitle(booking.rides);
  const nameOf = nameIn(popular);
  const documentName = useDocumentName();
  const { payment, documents } = booking;
  const payable = payment.state === "onlineDue" || payment.state === "failed" || payment.state === "checking";
  const { submit, pending, message } = useSubmit();
  const [asking, setAsking] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const router = useRouter();
  const waiting = booking.status === "PENDING";
  const proposed = booking.status === "ALTERNATIVE_PROPOSED";
  const confirmed = booking.status === "CONFIRMED";
  const failed = ["REJECTED", "DECLINED", "EXPIRED"].includes(booking.status) || (proposed && !booking.proposal?.open);
  /** Popüler yerler seçili gelir; öteki adresler listeden yeniden seçilir. Tarih boştur. */
  const again = () => {
    saveRides(booking.rides.map((ride) => newRide(ride.kind, ride.points.map((point) => newPoint({ text: nameOf(point), place: popular.find((place) => place.id === point.id) })), ride.passengers)));
    router.push("/reserveren");
  };
  const first = booking.rides[0]!;
  const steps: [LucideIcon, string, string][] = confirmed
    ? [
        [CarFront, t("booking.sure.pickup"), t("booking.sure.pickupText", { when: format.dateTime(first.pickupAt), place: nameOf(first.points[0]!) })],
        ...(payment.openCents > 0 ? [[Euro, t(booking.paymentChoice === "ONLINE" ? "booking.sure.online" : "booking.sure.inTaxi"), t(booking.paymentChoice === "ONLINE" ? "booking.sure.onlineText" : "booking.sure.inTaxiText", { amount: format.money(payment.openCents) })] as [LucideIcon, string, string]] : []),
      ]
    : failed
      ? [
          [CalendarDays, t("booking.failedNext.time"), t("booking.failedNext.timeText")],
          [Phone, t("booking.failedNext.call"), t("booking.failedNext.callText")],
        ]
      : received
    ? [
        [Search, t("booking.next.check"), t("booking.next.checkText")],
        [Mail, t("booking.next.mail"), t("booking.next.mailText", { email: booking.email })],
        [Euro, t("booking.next.pay"), t(booking.paymentChoice === "ONLINE" ? "booking.next.payOnline" : "booking.next.payInTaxi")],
      ]
    : [
        [Mail, t("booking.next.answer"), t("booking.next.answerText")],
        [Phone, t("booking.next.hurry"), t("booking.next.hurryText", { ref: booking.ref })],
      ];
  const heading = waiting ? (received ? "received" : "waiting") : booking.status === "WITHDRAWN" ? "withdrawn" : confirmed ? "confirmed" : booking.status === "REJECTED" ? "rejected" : booking.status === "DECLINED" ? "declined" : booking.status === "EXPIRED" || proposed ? "expired" : "other";
  if (proposed && booking.proposal?.open) return <ProposalChoice booking={booking} proposal={booking.proposal} token={token} nameOf={nameOf} title={title} onChange={onChange} />;
  return (
    <>
      <div role={withdrawn ? "status" : undefined}>
        <div className="flex flex-wrap gap-2">
          <RideStatus status={proposed ? "expired" : statuses[booking.status]} />
          {(confirmed || booking.status === "COMPLETED") && <PaymentStatus status={payment.state} />}
          {waiting && <PaymentStatus status="notDue" />}
        </div>
        <h1 className="mt-2 text-display-mobile md:text-heading">{t(`booking.head.${heading}.title`, { ref: booking.ref, when: format.dateTime(first.pickupAt) })}</h1>
        <p className="mt-1 mb-6 text-muted">{booking.status === "REJECTED" && booking.reason ? `${t(`booking.reasons.${booking.reason as RejectionReason}`)} ${t("booking.head.rejected.text")}` : t(`booking.head.${heading}.text`, { ref: booking.ref })}</p>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid gap-4">
          {(waiting || confirmed || failed) && (
            <Card className="md:p-7">
              <h2 className="text-section">{t(failed ? "booking.failedNext.title" : "booking.next.title")}</h2>
              <ul className="mt-4 grid gap-4">
                {steps.map(([Icon, name, text]) => (
                  <li key={name} className="flex gap-3">
                    <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block font-semibold">{name}</span>
                      <span className="block wrap-anywhere text-muted">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {(payable || documents.length > 0) && (
            <Card className="grid justify-items-start gap-3 md:p-7">
              <h2 className="text-section">{t("booking.payment")}</h2>
              {payable && (
                <ButtonLink href={`/betalen#${token}`} variant="accent">
                  {t("ride.payNow")}
                </ButtonLink>
              )}
              {documents.map((item) => (
                <DocumentButton key={item.id} document={item} token={token} name={documentName(item)} />
              ))}
            </Card>
          )}
          <div className="grid gap-3 md:flex">
            {waiting && received && <ButtonLink href={`/aanvraag#${token}`}>{t("booking.viewMine")}</ButtonLink>}
            {waiting && (
              <Button variant="secondary" onClick={() => setAsking(true)}>
                {t("ride.withdraw")}
              </Button>
            )}
            {failed && (
              <Button variant="accent" onClick={again}>
                {t(booking.status === "REJECTED" || booking.status === "DECLINED" ? "booking.otherTime" : "booking.again")}
              </Button>
            )}
            {!waiting && !failed && !confirmed && (
              <ButtonLink href="/reserveren" variant="accent">
                {t("booking.planNew")}
              </ButtonLink>
            )}
            {!received && (
              <ButtonLink href={waiting || failed || confirmed ? "/contact" : "/"} variant={waiting ? "quiet" : "secondary"}>
                {waiting || failed || confirmed ? t("common.contact") : t("states.notFound.action")}
              </ButtonLink>
            )}
          </div>
          {waiting && <p className="text-label text-muted">{t("booking.withdrawFree")}</p>}
          {confirmed && booking.rides.map((ride, index) => <p key={index} className="text-label text-muted">{booking.rides.length > 1 && `${title(index)}: `}{ride.limitCents ? t("booking.cancelTerms", { when: format.dateTime(ride.freeUntil), limit: format.money(ride.limitCents) }) : t("price.cancellationFree")}</p>)}
        </div>
        <Card className="grid gap-4">
          <h2 className="text-section">{booking.rides.length > 1 ? t("booking.yourRides") : t("trip.out")}</h2>
          {booking.rides.map((ride, index) => (
            <div key={index} className="grid gap-3 border-b border-hairline pb-4">
              {booking.rides.length > 1 && <h3 className="font-semibold">{title(index)}</h3>}
              <RoutePoints ride={ride} nameOf={nameOf} />
              {ride.targetArrivalAt && <ArrivalNotice ride={ride} />}
              <dl>
                <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(ride.pickupAt)}</DetailRow>
                <DetailRow label={t("forms.passengers")}>{ride.passengers}</DetailRow>
                {booking.rides.length > 1 && <DetailRow label={t("booking.price")}>{format.money(ride.grossCents)}</DetailRow>}
              </dl>
            </div>
          ))}
          <dl>
            <DetailRow label={t("ride.reference")}>{booking.ref}</DetailRow>
            <DetailRow label={t("forms.payment")}>{t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`)}</DetailRow>
            <DetailRow label={t("price.total")} strong>
              {format.money(booking.totalCents)}
            </DetailRow>
          </dl>
        </Card>
      </div>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        busy={pending}
        title={t("booking.withdrawTitle")}
        actions={
          <>
            <Button
              variant="danger"
              loading={pending}
              onClick={async () => {
                const result = await submit<Booking>({ method: "POST", path: "/bookings/withdraw", body: { token } });
                if (!result) return;
                setAsking(false);
                setWithdrawn(true);
                onChange(result);
              }}
            >
              {t("ride.withdraw")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <p>{t("booking.withdrawText")}</p>
        {message && (
          <div className="mt-3">
            <Alert tone="danger" live title={message} />
          </div>
        )}
      </Dialog>
    </>
  );
}
