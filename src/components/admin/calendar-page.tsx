"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { CalendarView } from "@/components/patterns/calendar";
import type { CalendarItem } from "@/components/patterns/calendar-row";
import { Button, ButtonLink } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/controls";
import { Dialog, Drawer } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DetailRow, SkeletonCard } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { CalendarData, CalendarEntry } from "@/server/requests";
import { AffectedRides } from "./affected-rides";
import { PageHeader } from "./page-header";
import { useQuery } from "./search-field";
import { useSubmit } from "./use-submit";

const Calendar = dynamic(() => import("@/components/patterns/calendar").then((module) => module.Calendar), { ssr: false, loading: () => <SkeletonCard /> });
const kinds = ["pending", "confirmed", "inProgress", "completed", "hold", "conflict", "blocked"] as const;
const exceptionKinds = ["CLOSED", "HOLIDAY", "VACATION"];

/** Gün, görünüm ve süzgeçler adrestedir; talep ekranından geri dönünce aynı takvim açılır. */
export function CalendarPage({ data, view, date, now }: { data: CalendarData; view: CalendarView; date: string; now: string }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const { get, set, pending } = useQuery();
  const [open, setOpen] = useState<string>();
  const [blocking, setBlocking] = useState(false);
  const chosen = get("r").split(",").filter(Boolean);
  const kind = get("kind");
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);

  const visible = data.entries.filter((entry) => (!kind || entry.kind === kind) && (chosen.length === 0 || entry.resources.length === 0 || entry.resources.some((item) => chosen.includes(item.id))));
  const reason = (entry: CalendarEntry) => (entry.reason && exceptionKinds.includes(entry.reason) ? t(`availability.kinds.${entry.reason as "CLOSED"}`) : entry.reason);
  const names = (entry: CalendarEntry) => entry.resources.map((item) => item.name).join(", ");
  const items: CalendarItem[] = visible.map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    start: entry.start,
    end: entry.end,
    title: entry.ref ?? t("calendar.kind.blocked"),
    detail: entry.kind === "hold" && entry.expiresAt ? t("calendar.heldUntil", { time: format.dateTimeCompact(entry.expiresAt) }) : entry.route ? `${entry.route.from} → ${entry.route.to}` : [reason(entry), names(entry)].filter(Boolean).join(" · "),
  }));
  const conflicts = [...new Set(data.entries.filter((entry) => entry.kind === "conflict").map((entry) => entry.ref!))];
  const entry = data.entries.find((item) => item.id === open);
  const hours = visible.length ? ([Math.min(6, ...visible.map((item) => Number(toLocal(item.start).time.slice(0, 2)))), 24] as [number, number]) : undefined;
  return (
    <>
      <PageHeader
        title={t("admin.calendar")}
        subtitle={t("agenda.subtitle")}
        action={
          <div className="flex flex-col gap-3 md:flex-row">
            <Button variant="secondary" onClick={() => setBlocking(true)}>
              {t("agenda.block")}
            </Button>
            <ButtonLink href="/admin/requests/new" variant="accent">
              {t("requests.add")}
            </ButtonLink>
          </div>
        }
      />
      {conflicts.length > 0 && (
        <div className="mb-4">
          <Alert tone="danger" title={t("agenda.conflicts", { count: conflicts.length, refs: conflicts.join(", ") })}>
            {t("agenda.conflictsText")}
          </Alert>
        </div>
      )}
      <div aria-busy={pending}>
        <Calendar
          view={view}
          onViewChange={(next) => set({ view: next === "week" ? "" : next })}
          date={date}
          onDateChange={(next) => set({ date: next })}
          now={now}
          items={items}
          hours={hours}
          onSelect={(item) => setOpen(item.id)}
          filters={
            <>
              {data.resources.map(({ id, name }) => (
                <FilterChip key={id} selected={chosen.includes(id)} onToggle={() => set({ r: (chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]).join(",") })}>
                  {name}
                </FilterChip>
              ))}
              {kinds.map((value) => (
                <FilterChip key={value} selected={kind === value} onToggle={() => set({ kind: kind === value ? "" : value })}>
                  {t(`calendar.kind.${value}`)}
                </FilterChip>
              ))}
            </>
          }
        />
      </div>
      <Drawer open={Boolean(entry)} onOpenChange={(next) => !next && setOpen(undefined)} title={entry?.ref ? t("agenda.ride", { ref: entry.ref }) : t("calendar.kind.blocked")}>
        {entry && (
          <div className="grid gap-4">
            <dl>
              <DetailRow label={t("ride.statusLabel")}>{t(`calendar.kind.${entry.kind}`)}</DetailRow>
              <DetailRow label={t("resources.from")}>{format.dateTime(entry.start)}</DetailRow>
              <DetailRow label={t("agenda.until")}>{format.dateTimeNumeric(entry.end)}</DetailRow>
              {entry.route && (
                <DetailRow label={t("ride.ride")}>
                  {entry.route.from} → {entry.route.to}
                </DetailRow>
              )}
              {entry.resources.length > 0 && <DetailRow label={t("plan.carAndDriver")}>{names(entry)}</DetailRow>}
              {entry.customer && <DetailRow label={t("requests.customer")}>{entry.customer.name}</DetailRow>}
              {entry.customer && <DetailRow label={t("forms.phone")}>{entry.customer.phone}</DetailRow>}
              {entry.reason && <DetailRow label={t("resources.reason")}>{reason(entry)}</DetailRow>}
              {entry.expiresAt && <DetailRow label={t("agenda.heldUntil")}>{format.dateTimeNumeric(entry.expiresAt)}</DetailRow>}
            </dl>
            {entry.bookingId && <ButtonLink href={`/admin/requests/${entry.bookingId}`}>{t(entry.kind === "pending" || entry.kind === "conflict" ? "ride.assess" : "agenda.openRide")}</ButtonLink>}
            {entry.customer && (
              <ButtonLink variant="secondary" href={`tel:${entry.customer.phone}`}>
                {t("requests.callCustomer")}
              </ButtonLink>
            )}
            {entry.blockId && <Reopen id={entry.blockId} onDone={() => setOpen(undefined)} />}
            {entry.kind === "blocked" && !entry.blockId && (
              <ButtonLink variant="secondary" href="/admin/settings/availability/exceptions">
                {t("agenda.openException")}
              </ButtonLink>
            )}
          </div>
        )}
      </Drawer>
      {blocking && <BlockDialog date={date} resources={data.resources} onClose={() => setBlocking(false)} />}
    </>
  );
}

function Reopen({ id, onDone }: { id: string; onDone: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  return (
    <>
      {message && <Alert tone="danger" live title={message} />}
      <Button
        variant="secondary"
        loading={pending}
        onClick={async () => {
          if (!(await submit({ method: "DELETE", path: `/admin/blocks/${id}` }))) return;
          toast({ message: t("resources.reopened") });
          onDone();
          router.refresh();
        }}
      >
        {t("resources.reopen")}
      </Button>
    </>
  );
}

const minuteOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

function BlockDialog({ date, resources, onClose }: { date: string; resources: CalendarData["resources"]; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [values, setValues] = useState({ date, from: "09:00", to: "10:00", resource: "-", reason: "" });
  const [asked, setAsked] = useState(false);
  const wrongTime = !values.from || !values.to || values.to <= values.from;
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  const save = async () => {
    setAsked(true);
    if (wrongTime || !values.date || !values.reason.trim()) return;
    const body = { resourceId: values.resource === "-" ? null : values.resource, dateFrom: values.date, dateTo: values.date, startMinute: minuteOf(values.from), endMinute: minuteOf(values.to), reason: values.reason };
    if (!(await submit({ method: "POST", path: "/admin/blocks", body }))) return;
    toast({ message: t("agenda.blocked") });
    onClose();
    router.refresh();
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      busy={pending}
      title={t("agenda.block")}
      actions={
        <>
          <Button loading={pending} onClick={() => void save()}>
            {t("agenda.block")}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t("common.back")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {error?.rides ? <AffectedRides rides={error.rides} /> : message && <Alert tone="danger" live title={message} />}
        <TextField type="date" label={t("dateTime.date")} value={values.date} error={fieldError("dateTo")} onChange={(event) => change({ date: event.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <TextField type="time" label={t("availability.from")} value={values.from} onChange={(event) => change({ from: event.target.value })} />
          <TextField type="time" label={t("availability.to")} value={values.to} error={asked && wrongTime ? t("availability.timeError") : undefined} onChange={(event) => change({ to: event.target.value })} />
        </div>
        <Select label={t("availability.for")} value={values.resource} onChange={(resource) => change({ resource })} options={[{ value: "-", label: t("availability.everyone") }, ...resources.map(({ id, name }) => ({ value: id, label: name }))]} />
        <TextField label={t("resources.reason")} hint={t("resources.reasonHint")} maxLength={300} value={values.reason} error={asked && !values.reason.trim() ? t("errors.fields.reason") : undefined} onChange={(event) => change({ reason: event.target.value })} />
      </div>
    </Dialog>
  );
}
