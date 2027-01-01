"use client";

import dayGridPlugin from "@fullcalendar/daygrid";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { ArrowLeftRight, Ban, CarFront, Check, ChevronLeft, ChevronRight, Clock, Flag, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { cx } from "@/components/ui/cx";
import { addDays, addMonths, startOfMonth, startOfWeek, toLocal } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";

const kinds = {
  confirmed: [Check, "border-success bg-success-soft", "text-success"],
  pending: [Clock, "border-dashed border-warning bg-warning-soft", "text-warning"],
  hold: [ArrowLeftRight, "border-dashed border-info bg-info-soft", "text-info"],
  inProgress: [CarFront, "border-info bg-info-soft", "text-info"],
  completed: [Flag, "border-outline bg-subtle", "text-muted"],
  cancelled: [X, "border-danger bg-danger-soft", "text-danger"],
  conflict: [TriangleAlert, "border-dashed border-danger bg-danger-soft", "text-danger"],
  blocked: [Ban, "border-dashed border-outline bg-subtle hatched", "text-muted"],
  buffer: [Clock, "border-dashed border-outline bg-subtle hatched", "text-muted"],
} satisfies Record<string, [LucideIcon, string, string]>;

export type CalendarKind = keyof typeof kinds;
export type CalendarView = "day" | "week" | "month" | "agenda";

/** Veri sunucuda role göre süzülmüş gelir; bileşen satır gizlemez. */
export interface CalendarItem {
  id: string;
  kind: CalendarKind;
  start: string;
  end: string;
  /** Referans numarası veya tür adı */
  title: string;
  detail?: string;
}

interface CalendarProps {
  view: CalendarView;
  onViewChange: (view: CalendarView) => void;
  /** Gösterilen dönemdeki herhangi bir Amsterdam günü */
  date: string;
  onDateChange: (date: string) => void;
  now: string;
  items: CalendarItem[];
  onSelect?: (item: CalendarItem) => void;
  filters?: ReactNode;
  /** Görünen ilk ve son saat */
  hours?: [number, number];
}

const period = (view: CalendarView, date: string): [string, string] => {
  if (view === "day") return [date, date];
  if (view === "month") return [startOfMonth(date), addDays(addMonths(startOfMonth(date), 1), -1)];
  const monday = startOfWeek(date);
  return [monday, addDays(monday, 6)];
};

const fcView = { day: "timeGridDay", week: "timeGridWeek", month: "dayGridMonth" } as const;
const wall = (instant: string) => {
  const { date, time } = toLocal(instant);
  return `${date}T${time}:00`;
};

export function Calendar({ view, onViewChange, date, onDateChange, now, items, onSelect, filters, hours = [6, 24] }: CalendarProps) {
  const t = useTranslations("calendar");
  const format = useFormat();
  const today = toLocal(now).date;
  const [from, to] = period(view, date);
  const step = (direction: 1 | -1) =>
    onDateChange(view === "month" ? addMonths(startOfMonth(date), direction) : addDays(date, direction * (view === "day" ? 1 : 7)));
  const heading = view === "day" ? `${format.weekday(date)} ${format.dateShort(date)}` : view === "month" ? format.monthYear(date) : format.range(from, to);
  const visible = items.filter((item) => toLocal(item.start).date <= to && toLocal(item.end).date >= from);
  const byId = new Map(items.map((item) => [item.id, item]));
  const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00:00`;

  const agenda = <Agenda items={visible} onSelect={onSelect} />;

  return (
    <section aria-label={t("label")} className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton icon={ChevronLeft} label={t("previous")} onClick={() => step(-1)} />
        <Button variant="secondary" onClick={() => onDateChange(today)}>
          {t("today")}
        </Button>
        <IconButton icon={ChevronRight} label={t("next")} onClick={() => step(1)} />
        <h2 aria-live="polite" className="mr-auto text-section">
          {heading}
        </h2>
        <Segmented
          label={t("view")}
          value={view}
          onChange={onViewChange}
          options={(["day", "week", "month", "agenda"] as const).map((value) => ({ value, label: t(value) }))}
        />
      </div>
      {filters && <div className="flex flex-wrap gap-2">{filters}</div>}
      {view === "agenda" ? (
        agenda
      ) : (
        <>
          {/* Hafta ve ay ızgarası dar ekrana sığmaz; aynı dönem liste olarak gösterilir. */}
          {view !== "day" && <div className="md:hidden">{agenda}</div>}
          <div className={cx("eg-calendar", view !== "day" && "hidden md:block")}>
            <FullCalendar
              key={`${view}-${date}`}
              plugins={[dayGridPlugin, timeGridPlugin]}
              initialView={fcView[view]}
              initialDate={date}
              // Anlar Amsterdam duvar saatine çevrilip verilir; tarayıcının saat dilimi sonucu değiştirmez.
              timeZone="UTC"
              now={wall(now)}
              firstDay={1}
              headerToolbar={false}
              allDaySlot={false}
              fixedWeekCount={false}
              nowIndicator
              height="auto"
              expandRows={false}
              slotDuration="01:00:00"
              slotMinTime={clock(hours[0])}
              slotMaxTime={clock(hours[1])}
              dayMaxEvents={2}
              eventDisplay="block"
              eventOrder="start,-duration"
              eventInteractive={Boolean(onSelect)}
              events={items.map((item) => ({ id: item.id, title: item.title, start: wall(item.start), end: wall(item.end) }))}
              slotLabelContent={({ date: value }) => value.toISOString().slice(11, 16)}
              dayHeaderContent={({ date: value }) => {
                const day = value.toISOString().slice(0, 10);
                return view === "month" ? format.weekday(day) : `${format.weekday(day)} ${format.dayNumber(day)}`;
              }}
              dayCellContent={({ date: value }) => view === "month" && format.dayNumber(value.toISOString().slice(0, 10))}
              moreLinkContent={({ num }) => t("more", { count: num })}
              moreLinkHint={(count) => t("more", { count })}
              moreLinkClick={({ date: value }) => {
                onDateChange(value.toISOString().slice(0, 10));
                onViewChange("day");
                return "timeGridDay";
              }}
              eventClick={({ event }) => {
                const item = byId.get(event.id);
                if (item) onSelect?.(item);
              }}
              eventContent={({ event }) => {
                const item = byId.get(event.id);
                return item && <CalendarEvent item={item} compact={view === "month"} />;
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}

export function CalendarEvent({ item, compact }: { item: CalendarItem; compact?: boolean }) {
  const t = useTranslations("calendar");
  const format = useFormat();
  const [Icon, box, color] = kinds[item.kind];
  const time = format.time(item.start);
  return (
    <div className={cx("h-full overflow-hidden text-label text-ink", compact ? "rounded-[4px] px-1.5 py-0.5" : "rounded-field border px-2 py-0.5", box)}>
      <p className="flex items-center gap-1.5 font-semibold">
        <Icon aria-hidden className={cx("size-4 shrink-0", color)} />
        <span className="numeric truncate">
          {compact ? time : item.kind === "buffer" ? item.title : `${time} · ${item.title}`}
          <span className="sr-only">
            {compact && ` ${item.title}`} {t(`kind.${item.kind}`)}
          </span>
        </span>
      </p>
      {!compact && item.detail && <p className="truncate">{item.detail}</p>}
    </div>
  );
}

export function AgendaRow({ item, onSelect }: { item: CalendarItem; onSelect?: (item: CalendarItem) => void }) {
  const t = useTranslations("calendar");
  const format = useFormat();
  const [Icon, , color] = kinds[item.kind];
  const soft = { confirmed: "bg-success-soft", pending: "bg-warning-soft", hold: "bg-info-soft", inProgress: "bg-info-soft", cancelled: "bg-danger-soft", conflict: "bg-danger-soft", completed: "bg-subtle", blocked: "bg-subtle", buffer: "bg-subtle" }[item.kind];
  const content = (
    <>
      <Icon aria-hidden className={cx("size-5 shrink-0", color)} />
      <span className="min-w-0 flex-1">
        <span className="numeric block font-semibold">
          {format.time(item.start)}–{format.time(item.end)} · {item.title}
        </span>
        <span className="block text-label">{[t(`kind.${item.kind}`), item.detail].filter((part) => part && part !== item.title).join(" · ")}</span>
      </span>
      {onSelect && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />}
    </>
  );
  const style = cx("flex min-h-16 w-full items-center gap-3 rounded-card px-4 py-3 text-left", soft);
  return onSelect ? (
    <button type="button" onClick={() => onSelect(item)} className={style}>
      {content}
    </button>
  ) : (
    <div className={style}>{content}</div>
  );
}

function Agenda({ items, onSelect }: { items: CalendarItem[]; onSelect?: (item: CalendarItem) => void }) {
  const t = useTranslations("calendar");
  const format = useFormat();
  const days = Map.groupBy(
    [...items].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    (item) => toLocal(item.start).date,
  );
  if (days.size === 0) return <p className="rounded-card border border-hairline bg-surface p-5 text-muted">{t("empty")}</p>;
  return (
    <div className="grid gap-4">
      {[...days].map(([day, rows]) => (
        <div key={day}>
          <h3 className="mb-2 font-semibold">{format.dayHeading(day)}</h3>
          <ul className="grid gap-3">
            {rows.map((item) => (
              <li key={item.id}>
                <AgendaRow item={item} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
