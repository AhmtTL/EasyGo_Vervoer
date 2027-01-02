import { ArrowLeftRight, CarFront, Clock, EuroIcon, Inbox, TriangleAlert } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { AgendaRow } from "@/components/patterns/calendar-row";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";
import { requireStaff } from "@/server/auth/staff";
import { listReviewable } from "@/server/cancellations";
import { getDb } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { listPayments } from "@/server/finance";
import { overview } from "@/server/requests";

export const generateMetadata = titled("admin.overview");

export default async function AdminPage() {
  await requireStaff();
  const [t, locale, { requests, today: rides, now }, money, review] = await Promise.all([getTranslations(), getLocale(), overview(getDb(), currentDrive()), listPayments(getDb(), { search: "", state: "open", month: null, page: 1 }), listReviewable(getDb())]);
  const toReview = review.waiting.length + review.disputes.length + review.incidents.length;
  const format = createFormat(locale);
  const { date, time } = toLocal(now);
  const waiting = requests.filter((row) => row.state !== "proposed");
  const conflicts = requests.filter((row) => row.state === "conflict");
  const greeting = Number(time.slice(0, 2)) < 12 ? "morning" : Number(time.slice(0, 2)) < 18 ? "afternoon" : "evening";
  const tiles = [
    { key: "waiting", icon: Inbox, value: waiting.length, text: waiting[0] ? t("overview.first", { when: format.dateTimeCompact(waiting[0].pickupAt) }) : t("overview.nothingWaiting"), line: waiting.length ? "border-warning" : "border-hairline" },
    { key: "conflicts", icon: TriangleAlert, value: conflicts.length, text: conflicts.length ? conflicts.map((row) => row.ref).join(", ") : t("overview.noConflicts"), line: conflicts.length ? "border-danger" : "border-hairline" },
    { key: "rides", icon: CarFront, value: rides.length, text: rides[0] ? t("overview.firstRide", { time: format.time(rides[0].pickupAt) }) : t("overview.noRides"), line: "border-hairline" },
    { key: "toPay", icon: EuroIcon, value: format.money(money.openCents), text: t("overview.toPayCount", { count: money.total }), line: "border-hairline" },
  ] as const;
  return (
    <>
      <PageHeader
        title={t(`overview.${greeting}`)}
        subtitle={`${format.dayHeading(date)}, ${time}`}
        action={
          <ButtonLink href="/admin/requests/new" variant="accent">
            {t("requests.add")}
          </ButtonLink>
        }
      />
      <ul className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {tiles.map(({ key, icon: Icon, value, text, line }) => (
          <li key={key} className={`rounded-card border bg-surface p-5 ${line}`}>
            <p className="flex items-center gap-2 text-muted">
              <Icon aria-hidden className="size-5" />
              {t(`overview.${key}`)}
            </p>
            <p className="numeric text-heading">{value}</p>
            <p className="text-label text-muted">{text}</p>
          </li>
        ))}
      </ul>
      {toReview > 0 && (
        <div className="mb-5">
          <Alert tone="warning" title={t("refunds.toReview", { count: toReview })}>
            <ButtonLink href="/admin/payments/cancellations" variant="secondary" className="mt-2">
              {t("review.title")}
            </ButtonLink>
          </Alert>
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {requests.length === 0 ? (
          <Alert tone="success" title={t("overview.done")}>
            {t("overview.doneText")}
          </Alert>
        ) : (
          <Card>
            <h2 className="text-section">{t("overview.attention")}</h2>
            <ul>
              {requests.slice(0, 8).map((row) => {
                const Icon = row.state === "conflict" || row.state === "passed" ? TriangleAlert : row.state === "proposed" ? ArrowLeftRight : Clock;
                return (
                  <li key={row.id} className="flex flex-col gap-3 border-b border-hairline py-4 last:border-b-0 last:pb-0 md:flex-row md:items-center">
                    <Icon aria-hidden className={`size-5 shrink-0 max-md:hidden ${row.state === "proposed" ? "text-info" : row.state === "new" ? "text-warning" : "text-danger"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{t(`overview.states.${row.state}`, { ref: row.ref })}</span>
                      <span className="block text-muted">
                        {format.dateTimeNumeric(row.pickupAt)}, {row.from} → {row.to}
                      </span>
                    </span>
                    <ButtonLink href={`/admin/requests/${row.id}`} variant="secondary">
                      {t(row.state === "conflict" ? "overview.solve" : row.state === "proposed" ? "requests.view" : "ride.assess")}
                      <span className="sr-only">: {row.ref}</span>
                    </ButtonLink>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        <Card className="grid gap-3">
          <h2 className="text-section">{t("overview.today", { day: format.dayHeading(date) })}</h2>
          {rides.length === 0 && <p className="text-muted">{t("overview.noRides")}</p>}
          <ul className="grid gap-3">
            {rides.map((ride) => (
              <li key={ride.id}>
                <AgendaRow href={`/admin/requests/${ride.bookingId}`} item={{ id: ride.id, kind: ride.status === "IN_PROGRESS" ? "inProgress" : ride.status === "COMPLETED" ? "completed" : "confirmed", start: ride.pickupAt, end: ride.endsAt, title: ride.ref, detail: `${ride.from} → ${ride.to}` }} />
              </li>
            ))}
          </ul>
          <ButtonLink href="/admin/calendar" variant="quiet" className="justify-self-start">
            {t("overview.openCalendar")}
          </ButtonLink>
        </Card>
      </div>
    </>
  );
}
