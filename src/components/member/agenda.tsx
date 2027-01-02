"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { PageHeader } from "@/components/admin/page-header";
import { useQuery } from "@/components/admin/search-field";
import type { CalendarView } from "@/components/patterns/calendar";
import { kinds, type CalendarItem, type CalendarKind } from "@/components/patterns/calendar-row";
import { RouteLabel } from "@/components/patterns/ride";
import { PaymentStatus, RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { cx } from "@/components/ui/cx";
import { Drawer } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { DetailRow, SkeletonCard } from "@/components/ui/surface";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { MemberRide } from "@/server/member";
import { PayLink } from "./rides";

const Calendar = dynamic(() => import("@/components/patterns/calendar").then((module) => module.Calendar), { ssr: false, loading: () => <SkeletonCard /> });

const shown = ["confirmed", "pending", "proposed", "completed", "cancelled"] as const;
type Shown = (typeof shown)[number];
const filterOf = (ride: MemberRide): Shown => (ride.status === "inProgress" ? "confirmed" : ride.status === "rejected" || ride.status === "withdrawn" || ride.status === "expired" ? "cancelled" : ride.status);

/** Yalnız hesabın kendi yolculukları gelir. Görünüm, gün ve süzgeç adreste durur. */
export function MemberAgenda({ rides, view, date, now }: { rides: MemberRide[]; view: CalendarView; date: string; now: string }) {
  const t = useTranslations();
  const format = useFormat();
  const { get, set, pending } = useQuery();
  const [open, setOpen] = useState<string>();
  const [filtering, setFiltering] = useState(false);
  const hidden = get("zonder").split(",").filter(Boolean);
  const visible = rides.filter((ride) => !hidden.includes(filterOf(ride)));
  const items: CalendarItem[] = visible.map((ride) => ({ id: ride.id, kind: (ride.status === "inProgress" ? "inProgress" : filterOf(ride)) as CalendarKind, label: t(`ride.status.${ride.status}`), start: ride.pickupAt, end: ride.endsAt, title: `${ride.from} → ${ride.to}` }));
  const ride = rides.find((item) => item.id === open);
  const today = toLocal(now).date;
  const next = rides.find((item) => item.group === "upcoming" && item.pickupAt > now);
  const idle = view === "day" && date === today && !rides.some((item) => toLocal(item.pickupAt).date === today);
  return (
    <>
      <PageHeader
        title={t("member.tabs.agenda")}
        subtitle={t("member.agendaText")}
        action={
          <ButtonLink href="/reserveren" variant="secondary">
            {t("member.newRide")}
          </ButtonLink>
        }
      />
      {idle && (
        <div className="mb-4">
          <Alert title={t("member.noneToday")}>{next ? t("member.nextIs", { when: format.dateTime(next.pickupAt) }) : t("member.noneNext")}</Alert>
        </div>
      )}
      <div aria-busy={pending}>
        <Calendar
          view={view}
          onViewChange={(value) => set({ weergave: value === "month" ? "" : value })}
          date={date}
          onDateChange={(value) => set({ datum: value })}
          now={now}
          items={items}
          onSelect={(item) => setOpen(item.id)}
          filters={
            <Button variant="secondary" aria-haspopup="dialog" onClick={() => setFiltering(true)}>
              {hidden.length ? t("member.filterActive", { count: shown.length - hidden.length }) : t("member.filter")}
            </Button>
          }
        />
      </div>
      <ul aria-label={t("member.legend")} className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-label text-muted">
        {shown.map((status) => {
          const [Icon, , color] = kinds[status];
          return (
            <li key={status} className="flex items-center gap-1.5">
              <Icon aria-hidden className={cx("size-4", color)} />
              {t(`ride.status.${status}`)}
            </li>
          );
        })}
      </ul>
      <Drawer open={Boolean(ride)} onOpenChange={(value) => !value && setOpen(undefined)} title={ride ? format.dateTime(ride.pickupAt) : ""}>
        {ride && (
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              <RideStatus status={ride.status} />
              <PaymentStatus status={ride.payment} />
            </div>
            <p className="font-semibold">
              <RouteLabel from={ride.from} to={ride.to} />
            </p>
            <dl>
              <DetailRow label={t("ride.reference")}>{ride.ref}</DetailRow>
              <DetailRow label={t("ride.fare")} strong>
                {format.money(ride.grossCents)}
              </DetailRow>
            </dl>
            {ride.status === "confirmed" && ride.limitCents > 0 && ride.freeUntil > now && <p className="text-muted">{t("member.freeUntil", { when: format.dateTime(ride.freeUntil) })}</p>}
            {ride.status === "confirmed" && ride.payable && (
              <PayLink bookingId={ride.bookingId} accent>
                {t("ride.payNow")}
              </PayLink>
            )}
            <ButtonLink href={`/mijn/ritten/${ride.bookingId}`} variant={ride.status === "proposed" ? "primary" : "secondary"}>
              {t(ride.status === "proposed" ? "actions.reviewProposal" : "member.viewRide")}
            </ButtonLink>
          </div>
        )}
      </Drawer>
      <Drawer open={filtering} onOpenChange={setFiltering} title={t("member.filterTitle")}>
        <div className="grid gap-2">
          {shown.map((status) => (
            <Checkbox key={status} label={t(`ride.status.${status}`)} checked={!hidden.includes(status)} onChange={(event) => set({ zonder: (event.target.checked ? hidden.filter((item) => item !== status) : [...hidden, status]).join(",") })} />
          ))}
        </div>
        <Button onClick={() => setFiltering(false)}>{t("member.filterShow", { count: visible.length })}</Button>
        <Button variant="quiet" disabled={!hidden.length} onClick={() => set({ zonder: "" })}>
          {t("states.noResults.action")}
        </Button>
      </Drawer>
    </>
  );
}
