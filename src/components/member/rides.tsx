"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";
import { RideCard } from "@/components/patterns/ride";
import { CancellationCards } from "@/components/booking/cancel";
import { nameIn } from "@/components/booking/details-form";
import { newPoint, newRide, saveRides } from "@/components/booking/draft";
import { ProposalChoice } from "@/components/booking/proposal-choice";
import { RoutePoints, useRideTitle } from "@/components/booking/ride-details";
import { ArrivalNotice } from "@/components/booking/airport";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentStatus, RideStatus, type RideStatusKey } from "@/components/ui/badge";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow } from "@/components/ui/surface";
import { paymentLabel, type RejectionReason } from "@/domain/contact";
import { useFormat } from "@/i18n/use-format";
import type { BookingView } from "@/server/bookings";
import type { MemberDocument, MemberRide } from "@/server/member";
import { DocumentList } from "./documents";

/** Kişisel bağlantı sunucuda kurulur ve yalnız yönlendirmede kullanılır; listede durmaz. */
export const PayLink = ({ bookingId, accent, children }: { bookingId: string; accent?: boolean; children: ReactNode }) => (
  <a href={`/mijn/ritten/${bookingId}/betalen`} className={buttonClass(accent ? "accent" : "primary")}>
    {children}
  </a>
);

export const CancelLink = ({ bookingId, children }: { bookingId: string; children: ReactNode }) => (
  <a href={`/mijn/ritten/${bookingId}/annuleren`} className={buttonClass("quiet")}>
    {children}
  </a>
);

export function MemberRideCard({ ride }: { ride: MemberRide }) {
  const t = useTranslations();
  const format = useFormat();
  const proposed = ride.status === "proposed";
  const note = proposed
    ? t("member.proposedNote", { asked: format.time(ride.askedAt), until: format.dateTimeCompact(ride.answerBefore!), time: format.time(ride.pickupAt) })
    : ride.status === "pending" ? t("ride.next.pending") : ride.status === "confirmed" && ride.payable ? t("ride.next.confirmed") : undefined;
  return (
    <RideCard
      heading="h2"
      route={ride}
      pickupAt={ride.pickupAt}
      status={ride.status}
      payment={ride.payment}
      grossCents={ride.grossCents}
      note={note}
      action={
        <div className="grid gap-2">
          {ride.status === "confirmed" && ride.payable && <PayLink bookingId={ride.bookingId}>{t("ride.payNow")}</PayLink>}
          <ButtonLink href={`/mijn/ritten/${ride.bookingId}`} variant={proposed ? "primary" : "secondary"}>
            {t(proposed ? "actions.reviewProposal" : ride.group === "requests" ? "ride.view" : "member.viewRide")}
            <span className="sr-only">: {ride.ref}</span>
          </ButtonLink>
        </div>
      }
    />
  );
}

export function ClaimBookings({ count }: { count: number }) {
  const t = useTranslations("member.claim");
  const router = useRouter();
  const { submit, pending, message } = useSubmit();
  return (
    <div className="mb-4">
      <Alert title={t("title", { count })}>
        <p>{t("text")}</p>
        {message && <p role="alert" className="mt-1 font-semibold text-danger">{message}</p>}
        <Button
          variant="secondary"
          className="mt-3"
          loading={pending}
          onClick={async () => {
            if (await submit({ method: "POST", path: "/me/bookings" })) router.refresh();
          }}
        >
          {t("action")}
        </Button>
      </Alert>
    </div>
  );
}

const statuses: Record<BookingView["status"], RideStatusKey> = { PENDING: "pending", ALTERNATIVE_PROPOSED: "proposed", CONFIRMED: "confirmed", REJECTED: "rejected", DECLINED: "withdrawn", EXPIRED: "expired", CANCELLED: "cancelled", COMPLETED: "completed", WITHDRAWN: "withdrawn" };

/** F14 yolculuk ayrıntısı. Öneri, iptal ve ödeme misafirdekiyle aynı bileşen ve uçları kullanır. */
export function MemberBooking({ id, initial, token, popular, documents }: { id: string; initial: BookingView; token: string; popular: PlaceOption[]; documents: MemberDocument[] }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const [booking, setBooking] = useState(initial);
  const [asking, setAsking] = useState(false);
  const { submit, pending, message } = useSubmit();
  const title = useRideTitle(booking.rides);
  const nameOf = nameIn(popular);
  const { proposal, payment } = booking;
  const first = booking.rides[0]!;
  const back = { href: "/mijn/ritten", label: t("nav.myRides") };
  const change = (next: BookingView) => {
    setBooking(next);
    router.refresh();
  };
  if (booking.status === "ALTERNATIVE_PROPOSED" && proposal?.open) return <ProposalChoice booking={booking} proposal={proposal} token={token} nameOf={nameOf} title={title} onChange={change} />;

  const waiting = booking.status === "PENDING";
  const cancelling = booking.rides.some((ride) => ride.cancellation);
  const cancellable = booking.rides.filter((ride) => ride.cancellable);
  const payable = payment.openCents > 0 && booking.paymentChoice === "ONLINE" && ["onlineDue", "failed", "checking"].includes(payment.state);
  const again = () => {
    saveRides(booking.rides.map((ride) => newRide(ride.kind, ride.points.map((point) => newPoint({ text: nameOf(point), place: popular.find((place) => place.id === point.id) })), ride.passengers)));
    router.push("/reserveren");
  };
  const status = booking.status === "ALTERNATIVE_PROPOSED" ? "expired" : statuses[booking.status];
  const running = booking.rides.some((ride) => ride.status === "IN_PROGRESS");
  return (
    <>
      <PageHeader back={back} title={format.dateTime(first.pickupAt)} subtitle={t("member.reference", { ref: booking.ref })} />
      <div className="mb-5 flex flex-wrap gap-2">
        <RideStatus status={running ? "inProgress" : status} />
        <PaymentStatus status={payment.state} />
      </div>
      {booking.status === "REJECTED" && booking.reason && (
        <div className="mb-4">
          <Alert tone="warning" title={t("booking.head.rejected.title")}>
            {t(`booking.reasons.${booking.reason as RejectionReason}`)} {t("booking.head.rejected.text")}
          </Alert>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="grid gap-4">
          {cancelling && <CancellationCards booking={booking} token={token} title={title} />}
          <Card className="grid gap-4">
            <h2 className="text-section">{t(booking.rides.length > 1 ? "booking.yourRides" : "trip.out")}</h2>
            {booking.rides.map((ride, index) => (
              <section key={ride.id} className="grid gap-3 border-b border-hairline pb-4 last:border-b-0 last:pb-0">
                {booking.rides.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{title(index)}</h3>
                    {ride.status === "CANCELLED" && <RideStatus status="cancelled" />}
                  </div>
                )}
                <RoutePoints ride={ride} nameOf={nameOf} />
                {ride.targetArrivalAt && <ArrivalNotice ride={ride} />}
                <dl>
                  <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(ride.pickupAt)}</DetailRow>
                  <DetailRow label={t("member.duration")}>{t("common.minutes", { value: Math.round(ride.seconds / 60) })}</DetailRow>
                  <DetailRow label={t("forms.passengers")}>{ride.passengers}</DetailRow>
                  <DetailRow label={t("price.distance")}>{t("common.km", { value: format.number(ride.metres / 1000, ride.metres % 1000 ? 1 : 0) })}</DetailRow>
                  {booking.rides.length > 1 && <DetailRow label={t("booking.price")}>{format.money(ride.grossCents)}</DetailRow>}
                </dl>
              </section>
            ))}
          </Card>
          {cancellable.length > 0 && (
            <Card className="grid gap-3">
              <h2 className="text-section">{t("member.cancelTitle")}</h2>
              {cancellable.map((ride) => (
                <p key={ride.id}>
                  {cancellable.length > 1 && `${title(booking.rides.indexOf(ride))}: `}
                  {ride.limitCents ? t("booking.cancelTerms", { when: format.dateTime(ride.freeUntil), limit: format.money(ride.limitCents) }) : t("price.cancellationFree")}
                </p>
              ))}
              <p className="text-muted">{t("cancel.otherTime")}</p>
              <div className="grid gap-2 md:flex">
                <ButtonLink href={`/aanvraag/annuleren#${token}`} variant="secondary">
                  {t("cancel.title")}
                </ButtonLink>
                <ButtonLink href="/contact" variant="quiet">
                  {t("member.askTime")}
                </ButtonLink>
              </div>
            </Card>
          )}
          {waiting && (
            <Card className="grid gap-3">
              <h2 className="text-section">{t("booking.next.title")}</h2>
              <p>{t("ride.next.pending")}</p>
              <p className="text-muted">{t("booking.withdrawFree")}</p>
              <div className="grid md:flex">
                <Button variant="secondary" onClick={() => setAsking(true)}>
                  {t("ride.withdraw")}
                </Button>
              </div>
            </Card>
          )}
          {documents.length > 0 && (
            <Card className="grid gap-3">
              <h2 className="text-section">{t("member.tabs.documents")}</h2>
              <DocumentList documents={documents} />
            </Card>
          )}
        </div>
        <div className="grid gap-4">
          <Card className="grid gap-3">
            <h2 className="text-section">{t("member.priceTitle")}</h2>
            <dl>
              <DetailRow label={t("forms.payment")}>{t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`)}</DetailRow>
              <DetailRow label={t("price.total")} strong>
                {format.money(booking.totalCents)}
              </DetailRow>
            </dl>
            {payable && (
              <PayLink bookingId={id} accent>
                {t("ride.payNow")}
              </PayLink>
            )}
          </Card>
          {!waiting && cancellable.length === 0 && !running && (
            <Card className="grid gap-3">
              <h2 className="text-section">{t("member.againTitle")}</h2>
              <p className="text-muted">{t("member.againText")}</p>
              <div className="grid md:flex">
                <Button variant="secondary" onClick={again}>
                  {t("member.again")}
                </Button>
              </div>
            </Card>
          )}
          <Card className="grid gap-3">
            <h2 className="text-section">{t("member.helpTitle")}</h2>
            <p className="text-muted">{t("member.helpText")}</p>
            <div className="grid md:flex">
              <ButtonLink href="/contact" variant="secondary">
                {t("common.contact")}
              </ButtonLink>
            </div>
          </Card>
        </div>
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
                const result = await submit<BookingView>({ method: "POST", path: "/bookings/withdraw", body: { token } });
                if (!result) return;
                setAsking(false);
                change(result);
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
        {message && <p role="alert" className="mt-3 font-semibold text-danger">{message}</p>}
      </Dialog>
    </>
  );
}
