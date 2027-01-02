"use client";

import { Calendar, Clock, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { DatePicker } from "@/components/patterns/date-picker";
import { RepeatedTime, TimeOptions } from "@/components/patterns/time-picker";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { FieldNote, frameTone } from "@/components/ui/field";
import { addDays, resolveLocalTime, today } from "@/domain/local-time";
import { ARRIVAL_STEP, type TripLimits } from "@/domain/trip";
import { useFormat } from "@/i18n/use-format";

interface Value {
  date: string;
  time: string;
  occurrence?: "first" | "second";
}
interface DateTimeFieldsProps {
  value: Value;
  onChange: (value: Value) => void;
  limits: TripLimits;
  errors: { date?: string; time?: string };
  /** Alış yerine istenen varış saati sorulur. */
  arrival?: boolean;
  /** Seçilen günün uygun saatleri; verilmezse bütün dilimler sorulabilir. */
  free?: string[];
}

/** Seçilen günde bugünden itibaren açık olan dilimler; yazın atlanan saat listeye girmez. */
function slots(date: string, { slotMinutes, minimumNoticeMinutes }: TripLimits) {
  const earliest = Date.now() + minimumNoticeMinutes * 60_000;
  const times: { time: string }[] = [];
  for (let minute = 0; minute < 1440; minute += slotMinutes) {
    const time = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
    const at = resolveLocalTime(date, time);
    const last = at.kind === "valid" ? at.instant : at.kind === "ambiguous" ? at.second : undefined;
    if (last && Date.parse(last) >= earliest) times.push({ time });
  }
  return times;
}

const two = (value: number) => String(value).padStart(2, "0");
const hours = Array.from({ length: 24 }, (_, hour) => ({ time: two(hour) }));
const minutes = Array.from({ length: 60 / ARRIVAL_STEP }, (_, index) => ({ time: two(index * ARRIVAL_STEP) }));

export function DateTimeFields({ value, onChange, limits, errors, arrival, free }: DateTimeFieldsProps) {
  const t = useTranslations("dateTime");
  const trip = useTranslations("trip");
  const format = useFormat();
  const [open, setOpen] = useState<"date" | "time">();
  const toggle = (next: "date" | "time") => setOpen(open === next ? undefined : next);
  // Tarih seçilmeden de bütün saatler görünür; uygunluk tarihle birlikte denetlenir.
  const times = open !== "time" ? [] : free ? free.map((time) => ({ time })) : slots(value.date || addDays(today(), 7), limits);
  const pointer = useRef(false);
  const fields = useRef<HTMLDivElement>(null);
  return (
    <div ref={fields} className="grid gap-4">
      <div className="grid grid-cols-2 items-start gap-3">
        <PickerButton icon={Calendar} label={t("date")} text={value.date && format.dateNumeric(value.date)} placeholder={trip("chooseDate")} error={errors.date} open={open === "date"} onClick={() => toggle("date")} />
        <PickerButton icon={Clock} label={arrival ? t("arrivalTime") : t("pickupTime")} text={value.time} placeholder={trip("chooseTime")} error={errors.time} open={open === "time"} onClick={() => toggle("time")} />
      </div>
      {open === "date" && (
        <DatePicker
          value={value.date || undefined}
          today={today()}
          max={addDays(today(), limits.maximumAdvanceDays)}
          onChange={(date) => {
            onChange({ date, time: value.time });
            setOpen("time");
          }}
        />
      )}
      {open === "time" && arrival && (
        <div className="grid gap-4 rounded-card border border-hairline bg-elevated p-4 shadow-menu">
          <TimeOptions label={t("hour")} times={hours} value={value.time.slice(0, 2) || undefined} onChange={(hour) => onChange({ date: value.date, time: `${hour}:${value.time.slice(3) || "00"}` })} />
          <TimeOptions label={t("minute")} times={minutes} value={value.time.slice(3) || undefined} onChange={(minute) => onChange({ date: value.date, time: `${value.time.slice(0, 2) || "12"}:${minute}` })} />
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(undefined);
              fields.current?.querySelector<HTMLElement>("[data-time]")?.focus();
            }}
          >
            {t("done")}
          </Button>
        </div>
      )}
      {open === "time" && !arrival && (
        <div onPointerDown={() => (pointer.current = true)} onKeyDown={() => (pointer.current = false)} className="rounded-card border border-hairline bg-elevated p-4 shadow-menu">
          {/* Gece saatleri listede kalır; görünüm sabah 08:00'den açılır. */}
          <div
            ref={(box) => {
              const target = box?.querySelector<HTMLElement>("input:checked, input[value='08:00']")?.closest("label");
              if (box && target && !box.dataset.ready) box.scrollTop = target.offsetTop - box.offsetTop - 8;
              if (box) box.dataset.ready = "true";
            }}
            className="relative max-h-72 overflow-y-auto p-1"
          >
            <TimeOptions
              label={t("pickupTime")}
              times={times}
              value={value.time}
              onChange={(time) => {
                onChange({ date: value.date, time });
                // Ok tuşlarıyla gezerken liste açık kalır; dokunulan saat seçimi bitirir.
                if (!pointer.current) return;
                setOpen(undefined);
                fields.current?.querySelector<HTMLElement>("[data-time]")?.focus();
              }}
            />
          </div>
          <p className="mt-2 text-label text-muted">{free ? (times.length ? t("freeHint") : trip("noFree")) : times.length ? t("requestHint") : trip("noTimes")}</p>
        </div>
      )}
      {value.date && value.time && resolveLocalTime(value.date, value.time).kind === "ambiguous" && <RepeatedTime date={value.date} time={value.time} value={value.occurrence} onChange={(occurrence) => onChange({ ...value, occurrence })} />}
    </div>
  );
}

interface PickerButtonProps {
  icon: LucideIcon;
  label: string;
  text: string;
  placeholder: string;
  error?: string;
  open: boolean;
  onClick: () => void;
}

function PickerButton({ icon: Icon, label, text, placeholder, error, open, onClick }: PickerButtonProps) {
  const id = useId();
  return (
    <div className="min-w-0">
      <span id={`${id}-label`} className="mb-1 block text-label font-semibold">
        {label}
      </span>
      <button type="button" id={id} data-time={Icon === Clock || undefined} aria-labelledby={`${id}-label ${id}`} aria-expanded={open} aria-describedby={error ? `${id}-error` : undefined} onClick={onClick} className={cx("field-frame numeric flex min-h-12 w-full items-center gap-2 px-3 text-left", frameTone(error ? "error" : "default"))}>
        <Icon aria-hidden className="size-5 shrink-0 text-muted max-md:hidden" />
        <span className={cx("min-w-0", !text && "text-muted")}>{text || placeholder}</span>
      </button>
      {error && (
        <FieldNote id={`${id}-error`} tone="error">
          {error}
        </FieldNote>
      )}
    </div>
  );
}
