"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useSubmit } from "@/components/admin/use-submit";
import { RouteLabel } from "@/components/patterns/ride";
import { PaymentStatus, RideStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow } from "@/components/ui/surface";
import { paymentLabel } from "@/domain/contact";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { BookingView } from "@/server/bookings";
import type { RideView } from "@/server/trips";
import { RoutePoints } from "./ride-details";

interface ProposalChoiceProps {
  booking: BookingView;
  proposal: NonNullable<BookingView["proposal"]>;
  token: string;
  nameOf: (point: RideView["points"][number]) => string;
  title: (index: number) => string;
  onChange: (booking: BookingView) => void;
}

/** AC-07: sayfayı açmak karar değildir. Eski ve yeni koşullar yan yana durur; değişen satır renkle ve yazıyla ayrılır. */
export function ProposalChoice({ booking, proposal, token, nameOf, title, onChange }: ProposalChoiceProps) {
  const t = useTranslations();
  const format = useFormat();
  const { submit, pending, message } = useSubmit();
  const [asking, setAsking] = useState<"ACCEPT" | "DECLINE">();
  const many = booking.rides.length > 1;
  const time = format.time(proposal.rides[0]!.pickupAt);
  const what = many ? "many" : "one";
  const rowsOf = (ride: RideView): [string, string, React.ReactNode?][] => [
    [t("dateTime.date"), format.dateFull(toLocal(ride.pickupAt).date)],
    [t("dateTime.pickupTime"), format.time(ride.pickupAt)],
    [t("ride.ride"), `${nameOf(ride.points[0]!)} – ${nameOf(ride.points.at(-1)!)}`, <RouteLabel key="route" from={nameOf(ride.points[0]!)} to={nameOf(ride.points.at(-1)!)} />],
    [t("booking.price"), format.money(ride.grossCents)],
    [t("booking.freeUntil"), ride.limitCents ? format.dateTimeNumeric(ride.freeUntil) : t("price.cancellationFree")],
    [t("booking.limit"), format.money(ride.limitCents)],
  ];
  const answer = async () => {
    const result = await submit<BookingView>({ method: "POST", path: "/proposals/respond", body: { token, proposalId: proposal.id, decision: asking } });
    if (!result) return;
    setAsking(undefined);
    onChange(result);
  };
  // Tek yolculukta üst başlık yoktur; düzey atlanmaz.
  const SideHeading = many ? "h3" : "h2";
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <RideStatus status="proposed" />
        <PaymentStatus status="notDue" />
      </div>
      <h1 className="mt-2 text-display-mobile md:text-heading">{t(`booking.offer.${what}.title`, { time })}</h1>
      <p className="mt-1 mb-6 text-muted">{proposal.message ?? t("booking.offer.text")}</p>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <Alert title={t("booking.offer.before", { when: format.dateTime(proposal.expiresAt) })}>{t("booking.offer.beforeText")}</Alert>
          {proposal.rides.map((ride, index) => {
            const [before, after] = [rowsOf(booking.rides[index]!), rowsOf(ride)];
            const changed = after.map((row, at) => row[1] !== before[at]![1]);
            return (
              <section key={index} className="grid gap-3">
                {many && <h2 className="text-section">{title(index)}</h2>}
                <div className="hidden overflow-hidden rounded-card border border-hairline bg-surface md:block">
                  <table className="w-full border-collapse text-left">
                    <caption className="sr-only">{t("booking.offer.compare")}</caption>
                    <thead className="bg-subtle text-label">
                      <tr>
                        <td className="px-4 py-3" />
                        <th scope="col" className="px-4 py-3">
                          {t("booking.offer.asked")}
                        </th>
                        <th scope="col" className="px-4 py-3">
                          {t("booking.offer.ours")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {after.map(([label, value, node], at) => (
                        <tr key={label} className={cx("border-t border-hairline", changed[at] && "bg-selected")}>
                          <th scope="row" className="px-4 py-3 font-normal text-muted">
                            {label}
                          </th>
                          <td className="numeric px-4 py-3">{before[at]![2] ?? before[at]![1]}</td>
                          <td className={cx("numeric px-4 py-3", changed[at] && "font-semibold text-primary")}>
                            {node ?? value}
                            {changed[at] && <span className="sr-only"> ({t("booking.offer.changed")})</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-3 md:hidden">
                  {[before, after].map((rows, side) => (
                    <Card key={side} className={side ? "border-primary" : undefined}>
                      <SideHeading className="mb-2 text-section">{t(side ? "booking.offer.ours" : "booking.offer.asked")}</SideHeading>
                      <dl className="grid gap-2">
                        {rows.map(([label, value, node], at) => (
                          <div key={label}>
                            <dt className="text-label text-muted">{label}</dt>
                            <dd className={cx("numeric flex justify-between gap-3", side === 1 && changed[at] && "font-semibold text-primary")}>
                              <span>{node ?? value}</span>
                              {side === 1 && changed[at] && <span className="text-label">{t("booking.offer.changed")}</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </Card>
                  ))}
                </div>
              </section>
            );
          })}
          <div className="grid gap-3 md:flex">
            <Button variant="accent" onClick={() => setAsking("ACCEPT")}>
              {t(`booking.offer.${what}.yes`, { time })}
            </Button>
            <Button variant="secondary" onClick={() => setAsking("DECLINE")}>
              {t("booking.offer.no")}
            </Button>
          </div>
          <p className="text-label text-muted">{t("booking.offer.notYet")}</p>
        </div>
        <Card className="grid gap-4">
          <h2 className="text-section">{t("booking.offer.proposal")}</h2>
          {proposal.rides.map((ride, index) => (
            <div key={index} className="grid gap-3 border-b border-hairline pb-4">
              {many && <h3 className="font-semibold">{title(index)}</h3>}
              <RoutePoints ride={ride} nameOf={nameOf} />
              <dl>
                <DetailRow label={t("dateTime.pickupTime")}>{format.dateTime(ride.pickupAt)}</DetailRow>
                <DetailRow label={t("forms.passengers")}>{ride.passengers}</DetailRow>
              </dl>
            </div>
          ))}
          <dl>
            <DetailRow label={t("ride.reference")}>{booking.ref}</DetailRow>
            <DetailRow label={t("forms.payment")}>{t(`forms.${paymentLabel(booking.paymentChoice, booking.inVehicleMethod)}`)}</DetailRow>
            <DetailRow label={t("price.total")} strong>
              {format.money(proposal.totalCents)}
            </DetailRow>
          </dl>
        </Card>
      </div>
      <Dialog
        open={Boolean(asking)}
        onOpenChange={(open) => !open && setAsking(undefined)}
        tone={asking === "DECLINE" ? "danger" : "info"}
        busy={pending}
        title={asking === "DECLINE" ? t("booking.offer.declineTitle") : t(`booking.offer.${what}.acceptTitle`, { time })}
        actions={
          <>
            <Button variant={asking === "DECLINE" ? "danger" : "primary"} loading={pending} onClick={() => void answer()}>
              {t(asking === "DECLINE" ? "booking.offer.declineTitleAction" : "booking.offer.accept")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <p>{asking === "DECLINE" ? t("booking.offer.declineText") : t("booking.offer.acceptText", { when: proposal.rides.map((ride) => format.dateTime(ride.pickupAt)).join(", "), amount: format.money(proposal.totalCents) })}</p>
        {message && (
          <div className="mt-3">
            <Alert tone="danger" live title={message} />
          </div>
        )}
      </Dialog>
    </>
  );
}
