"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { addDays, startOfWeek } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { CustomerSettings, HoursView } from "@/server/availability";
import { AffectedRides } from "./affected-rides";
import { RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

const two = (value: number) => String(value).padStart(2, "0");
const clock = (minute: number) => (minute === 1440 ? "24:00" : `${two(Math.floor(minute / 60))}:${two(minute % 60)}`);
/** "00:00" bitişte günün sonudur. */
const minuteOf = (time: string, end = false) => {
  const minute = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return end && minute === 0 ? 1440 : minute;
};
type Span = { startMinute: number; endMinute: number };
const showHours = (rows: Span[], closed: string) => (rows.length ? rows.map((row) => `${clock(row.startMinute)}–${clock(row.endMinute)}`).join(", ") : closed);

export function WeekHours({ week, today }: { week: HoursView["week"]; today: string }) {
  const t = useTranslations();
  const format = useFormat();
  const [editing, setEditing] = useState<number>();
  const monday = startOfWeek(today);
  const day = (weekday: number) => format.dayHeading(addDays(monday, weekday - 1)).split(" ").find((part) => !/^\d+$/.test(part) && part.length > 3) ?? "";
  const edited = week.find((item) => item.weekday === editing);
  if (edited) return <DayForm key={editing} day={day(edited.weekday)} row={edited} today={today} onClose={() => setEditing(undefined)} />;
  return (
    <Card>
      <h2 className="text-section">{t("availability.week")}</h2>
      <p className="mb-2 text-muted">{t("availability.weekText")}</p>
      <ul>
        {week.map((row) => (
          <li key={row.weekday} className="flex flex-col gap-2 border-b border-hairline py-3 last:border-b-0 md:flex-row md:items-center">
            <span className="w-32 font-semibold first-letter:uppercase">{day(row.weekday)}</span>
            <span className="min-w-0 flex-1">
              <span className="numeric block">{showHours(row.now, t("availability.closed"))}</span>
              {row.later.map((item) => (
                <span key={item.from} className="numeric block text-label text-muted">
                  {t("availability.fromDate", { date: format.dateNumeric(item.from), hours: showHours(item.hours, t("availability.closed")) })}
                </span>
              ))}
            </span>
            <Button variant="secondary" onClick={() => setEditing(row.weekday)}>
              {t("booking.change")}
              <span className="sr-only">: {day(row.weekday)}</span>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DayForm({ day, row, today, onClose }: { day: string; row: HoursView["week"][number]; today: string; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const asText = (span: Span) => ({ from: clock(span.startMinute), to: span.endMinute === 1440 ? "00:00" : clock(span.endMinute) });
  const [open, setOpen] = useState(row.now.length > 0);
  const [spans, setSpans] = useState(row.now.length ? row.now.map(asText) : [{ from: "08:00", to: "18:00" }]);
  const [validFrom, setValidFrom] = useState(today);
  const minutes = spans.map(({ from, to }) => ({ startMinute: minuteOf(from), endMinute: minuteOf(to, true) }));
  const wrong = (index: number) => {
    const { from, to } = spans[index]!;
    if (!from || !to || minutes[index]!.endMinute <= minutes[index]!.startMinute) return t("availability.timeError");
    return index > 0 && minutes[index]!.startMinute < minutes[index - 1]!.endMinute ? t("availability.overlap") : undefined;
  };
  const invalid = open && spans.some((_, index) => wrong(index));
  const save = async (keepRides: boolean) => {
    if (invalid || !validFrom) return;
    if (!(await submit({ method: "PUT", path: "/admin/availability/week", body: { weekday: row.weekday, validFrom, hours: open ? minutes : [], keepRides } }))) return;
    toast({ message: t("availability.saved") });
    onClose();
    router.refresh();
  };
  const set = (index: number, next: Partial<(typeof spans)[number]>) => setSpans(spans.map((span, at) => (at === index ? { ...span, ...next } : span)));
  if (error?.rides) {
    return (
      <div className="grid gap-4">
        <AffectedRides rides={error.rides} hours />
        <div className="flex flex-col gap-3 md:flex-row">
          <Button loading={pending} onClick={() => void save(true)}>
            {t("availability.keepRides")}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t("common.back")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <Card>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <h2 className="text-section first-letter:uppercase">{day}</h2>
        {message && !error?.field && <Alert tone="danger" live title={message} />}
        <Switch label={t("availability.openOn", { day })} checked={open} onChange={setOpen} />
        {open &&
          spans.map((span, index) => (
            <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3">
              <TextField type="time" label={t("availability.from")} value={span.from} error={wrong(index)} onChange={(event) => set(index, { from: event.target.value })} />
              <TextField type="time" label={t("availability.to")} value={span.to} onChange={(event) => set(index, { to: event.target.value })} />
              {spans.length > 1 && <IconButton icon={Trash2} className="mt-6" label={t("availability.removeSpan", { time: span.from })} onClick={() => setSpans(spans.filter((_, at) => at !== index))} />}
            </div>
          ))}
        {open && spans.length < 4 && (
          <Button variant="secondary" icon={Plus} className="justify-self-start" onClick={() => setSpans([...spans, { from: spans.at(-1)!.to, to: "" }])}>
            {t("availability.addSpan")}
          </Button>
        )}
        <TextField type="date" className="max-w-sm" label={t("availability.validFrom")} hint={t("availability.validFromHint")} min={today} value={validFrom} error={fieldError("validFrom")} onChange={(event) => setValidFrom(event.target.value)} />
        <div className="flex flex-col gap-3 md:flex-row">
          <Button type="submit" loading={pending} disabled={invalid}>
            {t("common.save")}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

const kinds = ["CLOSED", "OTHER_HOURS", "HOLIDAY", "VACATION"] as const;

export function Exceptions({ view, today }: { view: HoursView; today: string }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [adding, setAdding] = useState(false);
  type Row = HoursView["exceptions"][number];
  const dates = (row: Row) => (row.dateFrom === row.dateTo ? format.dateNumeric(row.dateFrom) : t("availability.period", { from: format.dateNumeric(row.dateFrom), to: format.dateNumeric(row.dateTo) }));
  const hours = (row: Row) => (row.kind === "OTHER_HOURS" ? `${clock(row.startMinute!)}–${clock(row.endMinute!)}` : t("availability.closed"));
  const remove = (row: Row) => (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={async () => {
        if (!(await submit({ method: "DELETE", path: `/admin/availability/exceptions/${row.id}` }))) return;
        toast({ message: t("availability.exceptionRemoved") });
        router.refresh();
      }}
    >
      {t("trip.remove")}
      <span className="sr-only">: {dates(row)}</span>
    </Button>
  );
  const cells: [string, string, (row: Row) => string][] = [
    ["kind", t("availability.kind"), (row) => [t(`availability.kinds.${row.kind}`), row.reason].filter(Boolean).join(" · ")],
    ["hours", t("availability.hours"), hours],
    ["for", t("availability.for"), (row) => row.resource ?? t("availability.everyone")],
  ];
  return (
    <Card className="grid gap-4">
      <h2 className="text-section">{t("availability.exceptions")}</h2>
      {message && <Alert tone="danger" live title={message} />}
      {view.exceptions.length === 0 ? (
        <p className="text-muted">{t("availability.noExceptions")}</p>
      ) : (
        <TableFrame>
          <DataTable
            caption={t("availability.exceptions")}
            rows={view.exceptions}
            rowKey={(row) => row.id}
            columns={[
              { key: "date", header: t("dateTime.date"), cell: (row) => <span className="font-semibold">{dates(row)}</span> },
              ...cells.map(([key, header, cell]) => ({ key, header, cell })),
              { key: "action", header: t("common.action"), cell: remove },
            ]}
            card={(row) => (
              <RecordCard title={dates(row)} rows={cells.map(([, header, cell]) => [header, cell(row)])} flat>
                {remove(row)}
              </RecordCard>
            )}
          />
        </TableFrame>
      )}
      <div className="flex flex-col gap-3 md:flex-row">
        <Button onClick={() => setAdding(true)}>{t("availability.addException")}</Button>
        <ButtonLink variant="secondary" href="/admin/calendar">
          {t("availability.blockHours")}
        </ButtonLink>
      </div>
      {adding && <ExceptionDialog resources={view.resources} today={today} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function ExceptionDialog({ resources, today, onClose }: { resources: HoursView["resources"]; today: string; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [values, setValues] = useState({ kind: "CLOSED" as (typeof kinds)[number], from: today, to: today, start: "08:00", end: "18:00", resource: "-", reason: "" });
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  const other = values.kind === "OTHER_HOURS";
  const wrong = other && (!values.start || !values.end || minuteOf(values.end, true) <= minuteOf(values.start));
  const save = async () => {
    if (wrong || !values.from || !values.to) return;
    const body = { kind: values.kind, dateFrom: values.from, dateTo: values.to, startMinute: other ? minuteOf(values.start) : null, endMinute: other ? minuteOf(values.end, true) : null, resourceId: values.resource === "-" ? null : values.resource, reason: values.reason };
    if (!(await submit({ method: "POST", path: "/admin/availability/exceptions", body }))) return;
    toast({ message: t("availability.exceptionSaved") });
    onClose();
    router.refresh();
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      busy={pending}
      title={t("availability.addException")}
      actions={
        <>
          <Button loading={pending} onClick={() => void save()}>
            {t("common.save")}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={onClose}>
            {t("common.back")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {error?.rides ? <AffectedRides rides={error.rides} hours /> : message && !fieldError("dateTo") && !fieldError("dateFrom") && <Alert tone="danger" live title={message} />}
        <Select label={t("availability.kind")} value={values.kind} onChange={(kind) => change({ kind })} options={kinds.map((value) => ({ value, label: t(`availability.kinds.${value}`) }))} />
        <div className="grid grid-cols-2 items-start gap-3">
          <TextField type="date" label={t("resources.from")} min={today} value={values.from} error={fieldError("dateFrom")} onChange={(event) => change({ from: event.target.value, to: event.target.value > values.to ? event.target.value : values.to })} />
          <TextField type="date" label={t("resources.to")} min={values.from} value={values.to} error={fieldError("dateTo")} onChange={(event) => change({ to: event.target.value })} />
        </div>
        {other && (
          <div className="grid grid-cols-2 items-start gap-3">
            <TextField type="time" label={t("availability.from")} value={values.start} error={wrong ? t("availability.timeError") : undefined} onChange={(event) => change({ start: event.target.value })} />
            <TextField type="time" label={t("availability.to")} value={values.end} onChange={(event) => change({ end: event.target.value })} />
          </div>
        )}
        <Select label={t("availability.for")} value={values.resource} onChange={(resource) => change({ resource })} options={[{ value: "-", label: t("availability.everyone") }, ...resources.map(({ id, name }) => ({ value: id, label: name }))]} />
        <TextField label={t("resources.reason")} hint={t("common.optional")} maxLength={300} value={values.reason} onChange={(event) => change({ reason: event.target.value })} />
      </div>
    </Dialog>
  );
}

const numbers = [
  ["bufferMinutes", 0, 240],
  ["minimumNoticeMinutes", 0, 10_080],
  ["maximumAdvanceDays", 1, 730],
  ["quoteValidityMinutes", 5, 1440],
  ["proposalReplyMinutes", 5, 10_080],
  ["airportMarginMinutes", 0, 240],
] as const;

/** Yeni değerler sonraki teklif ve onaylarda geçerlidir. */
export function CustomerSettingsForm({ settings }: { settings: CustomerSettings & { revision: number } }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [show, setShow] = useState(settings.showAvailability);
  const [slot, setSlot] = useState(String(settings.slotMinutes));
  const [texts, setTexts] = useState(() => Object.fromEntries(numbers.map(([key]) => [key, String(settings[key])])) as Record<(typeof numbers)[number][0], string>);
  const wrong = (key: (typeof numbers)[number][0], min: number, max: number) => (/^\d+$/.test(texts[key]) && Number(texts[key]) >= min && Number(texts[key]) <= max ? undefined : t("availability.numberError", { min, max }));
  const invalid = numbers.some(([key, min, max]) => wrong(key, min, max));
  return (
    <Card className="max-w-2xl">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (invalid) return;
          const body = { showAvailability: show, slotMinutes: Number(slot), ...Object.fromEntries(numbers.map(([key]) => [key, Number(texts[key])])) };
          if (!(await submit({ method: "PUT", path: "/admin/availability/settings", revision: settings.revision, body }))) return;
          toast({ message: t("availability.settingsSaved") });
          router.refresh();
        }}
      >
        <h2 className="text-section">{t("availability.customers")}</h2>
        {message && <Alert tone="danger" live title={message} />}
        <div>
          <Switch label={t("forms.showTimes")} checked={show} onChange={setShow} />
          <p className="text-label text-muted">{t(show ? "availability.showOn" : "availability.showOff")}</p>
        </div>
        <Select label={t("availability.settings.slotMinutes")} value={slot} onChange={setSlot} options={["5", "10", "15", "20", "30", "60"].map((value) => ({ value, label: t("common.minutes", { value }) }))} />
        <div className="grid gap-5 md:grid-cols-2">
          {numbers.map(([key, min, max]) => (
            <TextField key={key} inputMode="numeric" label={t(`availability.settings.${key}`)} suffix={t(key === "maximumAdvanceDays" ? "availability.days" : "forms.minuteUnit")} value={texts[key]} error={wrong(key, min, max)} onChange={(event) => setTexts({ ...texts, [key]: event.target.value.trim() })} />
          ))}
        </div>
        <Button type="submit" className="justify-self-start" loading={pending} disabled={invalid}>
          {t("common.save")}
        </Button>
      </form>
    </Card>
  );
}
