import { ArrowLeftRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { DocumentList } from "@/components/member/documents";
import { CancelLink, ClaimBookings, PayLink } from "@/components/member/rides";
import { RouteLabel } from "@/components/patterns/ride";
import { PaymentStatus, RideStatus } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Alert, StatePanel } from "@/components/ui/feedback";
import { Card, DetailRow } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { countGuestBookings, listMemberDocuments, listMemberRides } from "@/server/member";

export const generateMetadata = titled("nav.myRides");

export default async function MemberHome() {
  const member = await requireMember();
  const db = getDb();
  const [t, locale, rides, documents, guest] = await Promise.all([getTranslations(), getLocale(), listMemberRides(db, member.id), listMemberDocuments(db, member.id), countGuestBookings(db, member)]);
  const format = createFormat(locale);
  const now = new Date().toISOString();
  const hour = Number(toLocal(now).time.slice(0, 2));
  const offers = rides.filter((ride) => ride.status === "proposed");
  const next = rides.find((ride) => ride.group === "upcoming");
  const waiting = rides.filter((ride) => ride.status === "pending");
  const past = rides.filter((ride) => ride.group === "past").reverse();
  const kind = { OUT: t("trip.outward"), RETURN: t("trip.return"), EXTRA: t("trip.extraShort") };
  return (
    <>
      <PageHeader
        title={`${t(`overview.${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}`)}, ${member.name.split(" ")[0]}`}
        subtitle={t("member.intro")}
        action={
          <ButtonLink href="/reserveren" variant="secondary">
            {t("member.newRide")}
          </ButtonLink>
        }
      />
      {guest > 0 && <ClaimBookings count={guest} />}
      {rides.length === 0 && <StatePanel state="empty" actions={<ButtonLink href="/reserveren">{t("actions.request")}</ButtonLink>} />}
      <div className="grid gap-4">
        {offers.map((ride) => (
          <section key={ride.id} className="grid gap-3 rounded-card border border-selected-line bg-info-soft p-5 md:flex md:items-center">
            <ArrowLeftRight aria-hidden className="size-5 shrink-0 text-info" />
            <div className="flex-1">
              <h2 className="font-semibold">{t("member.offer", { when: format.dateTime(ride.pickupAt) })}</h2>
              <p>{t("member.offerText", { asked: format.time(ride.askedAt), until: format.dateTimeCompact(ride.answerBefore!) })}</p>
            </div>
            <ButtonLink href={`/mijn/ritten/${ride.bookingId}`}>{t("actions.reviewProposal")}</ButtonLink>
          </section>
        ))}
        {next && (
          <Card className="grid gap-3">
            <h2 className="text-section">{t("member.nextRide")}</h2>
            <div className="flex flex-wrap gap-2">
              <RideStatus status={next.status} />
              <PaymentStatus status={next.payment} />
            </div>
            <p className="text-heading">{format.dateTime(next.pickupAt)}</p>
            <p>
              <RouteLabel from={next.from} to={next.to} />
            </p>
            <dl className="grid gap-x-6 md:grid-cols-2">
              <DetailRow label={t("ride.fare")} strong>
                {format.money(next.grossCents)}
              </DetailRow>
              <DetailRow label={t("member.duration")}>{t("common.minutes", { value: Math.round(next.seconds / 60) })}</DetailRow>
            </dl>
            {next.status === "confirmed" && next.limitCents > 0 && next.freeUntil > now && <Alert title={t("member.freeUntil", { when: format.dateTime(next.freeUntil) })}>{t("member.afterFree", { limit: format.money(next.limitCents) })}</Alert>}
            <div className="grid gap-2 md:flex">
              {next.payable && next.status === "confirmed" && (
                <PayLink bookingId={next.bookingId} accent>
                  {t("ride.payNow")}
                </PayLink>
              )}
              <ButtonLink href={`/mijn/ritten/${next.bookingId}`} variant="secondary">
                {t("member.viewRide")}
              </ButtonLink>
              {next.status === "confirmed" && next.pickupAt > now && (
                <CancelLink bookingId={next.bookingId}>{t("cancel.title")}</CancelLink>
              )}
            </div>
          </Card>
        )}
        {waiting.length > 0 && (
          <Card>
            <h2 className="text-section">{t("ride.status.pending")}</h2>
            <ul>
              {waiting.map((ride) => (
                <li key={ride.id} className="grid gap-2 border-b border-hairline py-3 last:border-b-0 last:pb-0 md:flex md:items-center">
                  <div className="flex-1">
                    <p className="font-semibold">{format.dateTime(ride.pickupAt)}</p>
                    <p>
                      <RouteLabel from={ride.from} to={ride.to} />
                    </p>
                  </div>
                  <div>
                    <PaymentStatus status="notDue" />
                  </div>
                  <ButtonLink href={`/mijn/ritten/${ride.bookingId}`} variant="secondary">
                    {t("ride.view")}
                    <span className="sr-only">: {ride.ref}</span>
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {rides.length > 0 && (
          <div className="grid items-start gap-4 md:grid-cols-2">
            <Card className="grid gap-2">
              <h2 className="text-section">{t("member.past")}</h2>
              {past.length === 0 && <p className="text-muted">{t("common.none")}</p>}
              <ul>
                {past.slice(0, 3).map((ride) => (
                  <li key={ride.id} className="flex min-h-14 items-center justify-between gap-3">
                    <span className="min-w-0">
                      {format.dateTimeCompact(ride.pickupAt).slice(0, 5)} · {kind[ride.kind]} <span className="whitespace-nowrap">{ride.ref}</span>
                    </span>
                    <RideStatus status={ride.status} />
                  </li>
                ))}
              </ul>
              <ButtonLink href="/mijn/ritten?tab=eerder" variant="quiet" className="md:justify-self-start">
                {t("member.allPast")}
              </ButtonLink>
            </Card>
            <Card className="grid gap-3">
              <h2 className="text-section">{t("member.tabs.documents")}</h2>
              {documents.length ? <DocumentList documents={documents.slice(0, 2)} /> : <p className="text-muted">{t("common.none")}</p>}
              <ButtonLink href="/mijn/documenten" variant="quiet" className="md:justify-self-start">
                {t("member.allDocuments")}
              </ButtonLink>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
