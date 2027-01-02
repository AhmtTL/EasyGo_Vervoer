"use client";

import { History } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { RoutePoints, useRideTitle } from "@/components/booking/ride-details";
import { PaymentStatus, RefundStatus, RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextArea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { paymentLabel, rejectionReasons, type RejectionReason } from "@/domain/contact";
import type { Assignment } from "@/domain/planning";
import { useFormat } from "@/i18n/use-format";
import type { BookingFinance } from "@/server/finance";
import type { RequestDetail as Detail } from "@/server/requests";
import { AssignmentFields, bookingStatusKey, ConflictAlert, CostRows, PlanningRows, rideStatusKey } from "./planning";
import { RideActions } from "./cancellations";
import { RideProgress } from "./payments";
import { useSubmit } from "./use-submit";

const nameOf = (point: { label: string }) => point.label;

type Payment = Pick<BookingFinance, "state" | "openCents" | "paidCents" | "documents">;

export function RequestDetail({ request, payment }: { request: Detail; payment?: Payment }) {
  const t = useTranslations();
  const format = useFormat();
  const title = useRideTitle(request.rides);
  const { rides, customer, proposal } = request;
  const many = rides.length > 1;
  const conflicts = rides.flatMap((ride) => ride.planning?.conflicts ?? []);
  const open = request.status === "PENDING";
  const active = open || request.status === "CONFIRMED";
  const unknown = active && rides.some((ride) => !ride.planning);
  const names = [...new Set(rides.flatMap((ride) => (ride.planning ? [ride.planning.vehicle, ride.planning.driver] : [])))].join(" + ");
  return (
    <div className="grid gap-5">
      {request.passed && open ? (
        <Alert tone="danger" title={t("requests.passedTitle")}>
          {t("requests.passedText")}
        </Alert>
      ) : open && unknown ? (
        <Alert tone="warning" title={t("requests.planUnknown")}>
          {t("requests.planUnknownText")}
        </Alert>
      ) : active && conflicts.length > 0 ? (
        <ConflictAlert conflicts={conflicts} />
      ) : open ? (
        <Alert tone="success" title={t("plan.allFree", { names })}>
          {t("plan.enoughTime")}
        </Alert>
      ) : null}
      {proposal && (
        <Alert title={t("requests.held", { time: format.dateTime(proposal.rides[0]!.pickupAt), until: format.dateTimeCompact(proposal.expiresAt) })}>{t("requests.heldText", { minutes: Math.ceil(proposal.secondsLeft / 60) })}</Alert>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid min-w-0 gap-5">
          <Card className="grid gap-4">
            <h2 className="text-section">{t(many ? "booking.yourRidesAdmin" : "requests.asked")}</h2>
            <div className="flex flex-wrap gap-2">
              <RideStatus status={bookingStatusKey[request.status]} />
              {(request.status === "CONFIRMED" || request.status === "COMPLETED") && payment ? <PaymentStatus status={payment.state} /> : active || proposal ? <PaymentStatus status="notDue" /> : null}
            </div>
            {rides.map((ride, index) => (
              <div key={ride.id} className={many ? "grid gap-3 border-b border-hairline pb-4 last:border-b-0 last:pb-0" : "grid gap-3"}>
                {many && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{title(index)}</h3>
                    {!open && <RideStatus status={rideStatusKey[ride.status]} />}
                  </div>
                )}
                <RoutePoints ride={ride} nameOf={nameOf} />
                <dl>
                  <DetailRow label={t("ride.pickup")}>{format.dateTime(ride.pickupAt)}</DetailRow>
                  {ride.targetArrivalAt && <DetailRow label={t("booking.atAirport")}>{format.dateTime(ride.targetArrivalAt)}</DetailRow>}
                  <DetailRow label={t("requests.distance")}>
                    {t("common.km", { value: format.number(ride.metres / 1000, 1) })}, {t("common.minutes", { value: Math.round(ride.seconds / 60) })}
                  </DetailRow>
                  <DetailRow label={t("forms.passengers")}>{ride.passengers}</DetailRow>
                  <DetailRow label={t("ride.fare")} strong>
                    {format.money(ride.grossCents)}
                  </DetailRow>
                  {ride.manualReason && (
                    <>
                      <DetailRow label={t("requests.standardPrice")}>{ride.standardCents === null ? t("plan.unknown") : format.money(ride.standardCents)}</DetailRow>
                      <DetailRow label={t("requests.priceReason")}>{ride.manualReason}</DetailRow>
                    </>
                  )}
                  <DetailRow label={t("booking.freeUntil")}>{ride.limitCents ? format.dateTimeNumeric(ride.freeUntil) : t("price.cancellationFree")}</DetailRow>
                  {ride.limitCents > 0 && <DetailRow label={t("booking.limit")}>{format.money(ride.limitCents)}</DetailRow>}
                </dl>
              </div>
            ))}
            <dl className="border-t border-hairline pt-2">
              <DetailRow label={t("forms.payment")}>{t(`forms.${paymentLabel(request.paymentChoice, request.inVehicleMethod)}`)}</DetailRow>
              {many && (
                <DetailRow label={t("price.total")} strong>
                  {format.money(request.totalCents)}
                </DetailRow>
              )}
            </dl>
          </Card>
          <Card className="grid gap-3">
            <h2 className="text-section">{t("requests.customer")}</h2>
            <dl>
              <DetailRow label={t("forms.name")}>{customer.name}</DetailRow>
              {customer.company && <DetailRow label={t("customers.company")}>{customer.company}</DetailRow>}
              <DetailRow label={t("forms.phone")}>{customer.phone}</DetailRow>
              <DetailRow label={t("forms.email")}>
                <span className="wrap-anywhere">{customer.email}</span>
              </DetailRow>
            </dl>
            <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
              <ButtonLink variant="secondary" href={`tel:${customer.phone}`}>
                {t("requests.call")}
              </ButtonLink>
              <ButtonLink variant="secondary" href={`mailto:${customer.email}`}>
                {t("requests.email")}
              </ButtonLink>
              <ButtonLink variant="quiet" href={`/admin/customers/${customer.id}`}>
                {t("requests.openCustomer")}
              </ButtonLink>
            </div>
          </Card>
          <HistoryCard request={request} />
        </div>
        <div className="grid min-w-0 gap-5">
          {open && <Decision request={request} blocked={conflicts.length > 0 || unknown || request.passed} />}
          {proposal && <ProposalActions request={request} />}
          {!open && !proposal && <Current request={request} />}
          {rides.map((ride, index) => (ride.status === "CONFIRMED" || ride.status === "IN_PROGRESS") && <RideProgress key={`${ride.id}-${ride.revision}`} ride={ride} title={many ? title(index) : undefined} />)}
          {rides.map((ride, index) => (ride.status === "CONFIRMED" || ride.status === "IN_PROGRESS") && <RideActions key={`actions-${ride.id}-${ride.revision}`} ride={ride} title={many ? title(index) : undefined} />)}
          {request.cancellations.map((item) => (
            <Card key={item.id} className="grid gap-3">
              <h2 className="text-section">{t("review.cancellation")}</h2>
              <div>{item.refund && <RefundStatus status={item.refund} />}</div>
              <dl>
                <DetailRow label={t("cancel.receivedAt")}>{format.dateTimeNumeric(item.receivedAt)}</DetailRow>
                <DetailRow label={t("requests.decision")}>{t(`review.decisions.${item.decision}`)}</DetailRow>
                {item.feeCents !== null && <DetailRow label={t("review.kept")}>{format.money(item.feeCents)}</DetailRow>}
              </dl>
              <ButtonLink href={`/admin/payments/cancellations/${item.id}`} variant={item.decision === "REVIEW" ? "primary" : "secondary"}>
                {t(item.decision === "REVIEW" ? "ride.assess" : "refunds.openCancellation")}
              </ButtonLink>
            </Card>
          ))}
          {request.incidents.map((item) => (
            <ButtonLink key={item.id} href={`/admin/payments/incidents/${item.id}`} variant={item.open ? "primary" : "secondary"}>
              {t(`incident.kinds.${item.kind}`)}
            </ButtonLink>
          ))}
          {payment && (request.status === "CONFIRMED" || request.status === "COMPLETED" || request.cancellations.length > 0) && <PaymentCard id={request.id} payment={payment} />}
          {request.status === "CONFIRMED" && rides.map((ride, index) => ride.status === "CONFIRMED" && ride.assigned && <Assign key={`${ride.id}-${ride.revision}`} ride={ride} assigned={ride.assigned} resources={request.resources} title={many ? title(index) : undefined} />)}
          {active && (
            <Card className="grid gap-4">
              <h2 className="text-section">{t("plan.title")}</h2>
              {rides.map(
                (ride, index) =>
                  ride.planning && (
                    <div key={ride.id} className="grid gap-2">
                      {many && <h3 className="font-semibold">{title(index)}</h3>}
                      <PlanningRows planning={ride.planning} assigned={Boolean(ride.assigned)} />
                    </div>
                  ),
              )}
              {unknown && <p className="text-muted">{t("requests.planUnknownText")}</p>}
            </Card>
          )}
          {active && rides.some((ride) => ride.planning) && (
            <Card className="grid gap-3">
              <div>
                <h2 className="text-section">{t("plan.internalCosts")}</h2>
                <p className="text-label text-muted">{t("plan.internalCostsText")}</p>
              </div>
              {rides.map(
                (ride, index) =>
                  ride.planning &&
                  (index === 0 || ride.planning.costs?.known) && (
                    <div key={ride.id}>
                      {many && ride.planning.costs?.known && <h3 className="font-semibold">{title(index)}</h3>}
                      <CostRows planning={ride.planning} />
                    </div>
                  ),
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function PaymentCard({ id, payment }: { id: string; payment: Payment }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("finance.payment")}</h2>
      <dl>
        <DetailRow label={t("finance.paidTotal")}>{format.money(payment.paidCents)}</DetailRow>
        <DetailRow label={t("finance.due")} strong>
          {format.money(payment.openCents)}
        </DetailRow>
        {payment.documents.map((item) => (
          <DetailRow key={item.id} label={t(`finance.invoices.types.${item.type}`)}>
            {item.number}
          </DetailRow>
        ))}
      </dl>
      <ButtonLink href={`/admin/payments/${id}`} variant="secondary">
        {t("finance.openPayment")}
      </ButtonLink>
    </Card>
  );
}

function HistoryCard({ request }: { request: Detail }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <Card>
      <h2 className="mb-3 text-section">{t("requests.history")}</h2>
      <ol className="grid gap-3">
        {[
          ...request.history.map((item) => ({ id: item.id, at: item.createdAt, text: t("requests.by", { action: t(`audit.actions.${item.action}` as "audit.actions.booking.confirmed"), name: item.actorLabel }) })),
          { id: "received", at: request.createdAt, text: request.source === "MANUAL" ? t("requests.receivedManual", { name: request.recordedBy ?? "–" }) : t("requests.received") },
        ].map((item) => (
          <li key={item.id} className="flex gap-3">
            <History aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            <span>
              <span className="block font-semibold">{item.text}</span>
              <span className="block text-label text-muted">{format.dateTimeNumeric(item.at)}</span>
            </span>
          </li>
        ))}
      </ol>
      {(request.acceptanceNote || request.acceptanceMethod !== "WEB") && (
        <p className="mt-3 text-muted">
          {t(`manual.methods.${request.acceptanceMethod}`)}
          {request.acceptanceNote && `: ${request.acceptanceNote}`}
        </p>
      )}
      {request.internalNote && (
        <p className="mt-3 wrap-anywhere">
          <span className="font-semibold">{t("requests.note")}: </span>
          {request.internalNote}
        </p>
      )}
    </Card>
  );
}

function Current({ request }: { request: Detail }) {
  const t = useTranslations();
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("requests.current")}</h2>
      <dl>
        <DetailRow label={t("requests.decision")}>{t(`ride.status.${bookingStatusKey[request.status]}`)}</DetailRow>
        {request.decidedBy && <DetailRow label={t("requests.decidedBy")}>{request.decidedBy}</DetailRow>}
        {request.decidedAt && <DetailRow label={t("requests.decidedAt")}>{format.dateTimeNumeric(request.decidedAt)}</DetailRow>}
        {request.customerReason && <DetailRow label={t("resources.reason")}>{t(`requests.reasons.${request.customerReason as RejectionReason}`)}</DetailRow>}
      </dl>
      <ButtonLink href="/admin/requests" variant="secondary">
        {t("requests.back")}
      </ButtonLink>
    </Card>
  );
}

/** Kaybeden karar: kayıt yenilenir, ileti ekranda kalır. */
function useDecision() {
  const router = useRouter();
  const toast = useToast();
  const api = useSubmit();
  return {
    ...api,
    async decide(request: Parameters<typeof api.submit>[0], done: string): Promise<boolean> {
      const result = await api.submit(request);
      if (result) toast({ message: done });
      router.refresh();
      return Boolean(result);
    },
  };
}

function Decision({ request, blocked }: { request: Detail; blocked: boolean }) {
  const t = useTranslations();
  const format = useFormat();
  const path = `/admin/bookings/${request.id}`;
  const { decide, pending, message, error } = useDecision();
  const [dialog, setDialog] = useState<"approve" | "reject">();
  const [reason, setReason] = useState<RejectionReason>("NO_TAXI");
  const [note, setNote] = useState("");
  const [chosen, setChosen] = useState<Record<number, Assignment>>({});
  const planned = request.rides.map((ride, index) => chosen[index] ?? (ride.planning ? { vehicleId: ride.planning.vehicleId, driverId: ride.planning.driverId } : undefined));
  const choice = request.resources.vehicles.length > 1 || request.resources.drivers.length > 1;
  const first = request.rides[0]!;
  const propose = (
    <ButtonLink href={`/admin/requests/${request.id}/proposal`} variant={blocked ? "primary" : "secondary"} block>
      {t("requests.propose")}
    </ButtonLink>
  );
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t(blocked ? "requests.solve" : "requests.decide")}</h2>
      {message && !dialog && (error?.conflicts ? <ConflictAlert conflicts={error.conflicts} live /> : <Alert tone="danger" live title={message} />)}
      {blocked && propose}
      <Button variant="accent" block disabled={blocked} onClick={() => setDialog("approve")}>
        {t("requests.confirm")}
      </Button>
      {!blocked && propose}
      <Button variant="quiet" block onClick={() => setDialog("reject")}>
        {t("requests.reject")}
      </Button>
      <p className="text-label text-muted">{t(blocked ? "requests.confirmBlocked" : request.paymentChoice === "ONLINE" ? "requests.confirmOnline" : "requests.confirmInTaxi")}</p>
      <Dialog
        open={dialog === "approve"}
        onOpenChange={(open) => setDialog(open ? "approve" : undefined)}
        busy={pending}
        title={t("requests.confirmTitle", { ref: request.ref })}
        actions={
          <>
            <Button
              loading={pending}
              onClick={async () => {
                await decide({ method: "POST", path: `${path}/approve`, revision: request.revision, body: { assignments: planned } }, t("requests.confirmed"));
                setDialog(undefined);
              }}
            >
              {t("requests.confirm")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setDialog(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <p>
          {request.rides.length > 1 ? t("requests.rides", { count: request.rides.length }) : format.dateTime(first.pickupAt)}
          {!choice && first.planning && `, ${first.planning.vehicle}, ${first.planning.driver}`}. {t("requests.confirmText")}
        </p>
        {choice &&
          request.rides.map(
            (ride, index) =>
              planned[index] && (
                <div key={ride.id} className="mt-4">
                  {request.rides.length > 1 && <p className="mb-2 font-semibold">{format.dateTime(ride.pickupAt)}</p>}
                  <AssignmentFields resources={request.resources} planning={ride.planning} value={planned[index]} onChange={(value) => setChosen({ ...chosen, [index]: value })} />
                </div>
              ),
          )}
      </Dialog>
      <Dialog
        open={dialog === "reject"}
        onOpenChange={(open) => setDialog(open ? "reject" : undefined)}
        tone="danger"
        busy={pending}
        title={t("requests.reject")}
        actions={
          <>
            <Button
              variant="danger"
              loading={pending}
              onClick={async () => {
                await decide({ method: "POST", path: `${path}/reject`, revision: request.revision, body: { reason, note } }, t("requests.rejected"));
                setDialog(undefined);
              }}
            >
              {t("requests.reject")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setDialog(undefined)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Select label={t("requests.customerReason")} value={reason} onChange={setReason} options={rejectionReasons.map((value) => ({ value, label: t(`requests.reasons.${value}`) }))} />
          <TextArea label={t("requests.note")} hint={t("requests.noteHint")} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
      </Dialog>
    </Card>
  );
}

function ProposalActions({ request }: { request: Detail }) {
  const t = useTranslations();
  const { decide, pending, message } = useDecision();
  const [asking, setAsking] = useState(false);
  const path = `/admin/bookings/${request.id}/proposal`;
  const proposal = request.proposal!;
  const format = useFormat();
  return (
    <Card className="grid gap-3">
      <h2 className="text-section">{t("requests.whatNow")}</h2>
      {message && <Alert tone="danger" live title={message} />}
      <dl>
        {proposal.rides.map((ride, index) => (
          <DetailRow key={index} label={format.dateTimeNumeric(request.rides[index]!.pickupAt)}>
            {format.dateTimeNumeric(ride.pickupAt)}
          </DetailRow>
        ))}
        <DetailRow label={t("price.total")}>{format.money(proposal.totalCents)}</DetailRow>
      </dl>
      <ButtonLink variant="secondary" href={`tel:${request.customer.phone}`} block>
        {t("requests.callCustomer")}
      </ButtonLink>
      <Button variant="secondary" block loading={pending && !asking} onClick={() => void decide({ method: "POST", path: `${path}/resend` }, t("requests.resent"))}>
        {t("requests.resend")}
      </Button>
      <ButtonLink variant="secondary" href={`/admin/requests/${request.id}/proposal`} block>
        {t("requests.propose")}
      </ButtonLink>
      <Button variant="quiet" block onClick={() => setAsking(true)}>
        {t("requests.withdraw")}
      </Button>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        busy={pending}
        title={t("requests.withdrawTitle")}
        actions={
          <>
            <Button
              variant="danger"
              loading={pending}
              onClick={async () => {
                await decide({ method: "DELETE", path, revision: request.revision }, t("requests.withdrawn"));
                setAsking(false);
              }}
            >
              {t("requests.withdraw")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {t("requests.withdrawText")}
      </Dialog>
    </Card>
  );
}

function Assign({ ride, assigned, resources, title }: { ride: Detail["rides"][number]; assigned: Assignment; resources: Detail["resources"]; title?: string }) {
  const t = useTranslations();
  const { decide, pending, message, error } = useDecision();
  const [value, setValue] = useState(assigned);
  const same = value.vehicleId === assigned.vehicleId && value.driverId === assigned.driverId;
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">
        {t("plan.assignment")}
        {title && ` · ${title}`}
      </h2>
      {message && (error?.conflicts ? <ConflictAlert conflicts={error.conflicts} live /> : <Alert tone="danger" live title={message} />)}
      <AssignmentFields resources={resources} planning={ride.planning} value={value} onChange={setValue} />
      <Button variant="secondary" disabled={same} loading={pending} onClick={() => void decide({ method: "PUT", path: `/admin/rides/${ride.id}/assignment`, revision: ride.revision, body: value }, t("plan.assignmentSaved"))}>
        {t("plan.saveAssignment")}
      </Button>
    </Card>
  );
}
