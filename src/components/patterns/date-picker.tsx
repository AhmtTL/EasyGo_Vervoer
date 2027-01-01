"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { addDays, addMonths, monthGrid, startOfMonth, startOfWeek } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";

interface DatePickerProps {
  /** YYYY-AA-GG, Amsterdam takvim günü */
  value: string | undefined;
  onChange: (date: string) => void;
  today: string;
  min?: string;
  max?: string;
  isUnavailable?: (date: string) => boolean;
}

const steps: Record<string, (date: string) => string> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  Home: startOfWeek,
  End: (date) => addDays(startOfWeek(date), 6),
  PageUp: (date) => addMonths(date, -1),
  PageDown: (date) => addMonths(date, 1),
};

/** Pazartesi başlangıçlı ay. Oklar gün, Page tuşları ay değiştirir; ızgarada tek sekme durağı vardır. */
export function DatePicker({ value, onChange, today, min = today, max, isUnavailable }: DatePickerProps) {
  const t = useTranslations("dateTime");
  const format = useFormat();
  const id = useId();
  const [focused, setFocused] = useState(value ?? today);
  const moved = useRef(false);
  const cell = useRef<HTMLButtonElement>(null);
  const month = startOfMonth(focused);
  const days = monthGrid(month);

  const clamp = (date: string) => (date < min ? min : max && date > max ? max : date);
  useEffect(() => {
    if (moved.current) cell.current?.focus();
    moved.current = false;
  }, [focused]);

  const showMonth = (step: number) => setFocused(clamp(addMonths(month, step)));
  const first = days[0]!;

  return (
    <div className="w-full max-w-90 rounded-card border border-hairline bg-elevated p-4 shadow-menu">
      <div className="mb-2 flex items-center justify-between">
        <IconButton icon={ChevronLeft} label={t("previousMonth")} disabled={addDays(month, -1) < min} onClick={() => showMonth(-1)} />
        <h3 id={id} aria-live="polite" className="text-section">
          {format.monthYear(month)}
        </h3>
        <IconButton icon={ChevronRight} label={t("nextMonth")} disabled={max !== undefined && addMonths(month, 1) > max} onClick={() => showMonth(1)} />
      </div>
      <table
        role="grid"
        aria-labelledby={id}
        onKeyDown={(event) => {
          const next = steps[event.key]?.(focused);
          if (!next) return;
          event.preventDefault();
          moved.current = clamp(next) !== focused;
          setFocused(clamp(next));
        }}
        className="w-full table-fixed text-center"
      >
        <thead>
          <tr>
            {format.weekdays(first).map((name) => (
              <th key={name} scope="col" className="h-10 text-label font-semibold text-muted">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, week) => (
            <tr key={days[week * 7]}>
              {days.slice(week * 7, week * 7 + 7).map((date) => {
                const outside = date.slice(0, 7) !== month.slice(0, 7);
                const blocked = !outside && (isUnavailable?.(date) ?? false);
                const disabled = outside || date < min || (max !== undefined && date > max);
                const selected = date === value && !outside;
                const label = [format.dateFull(date), date === today && t("today"), blocked && t("unavailable")].filter(Boolean).join(", ");
                return (
                  <td key={date} role="gridcell" aria-selected={selected} className="p-0.5">
                    <button
                      type="button"
                      ref={date === focused ? cell : undefined}
                      tabIndex={date === focused ? 0 : -1}
                      disabled={disabled}
                      aria-disabled={blocked || undefined}
                      aria-label={label}
                      aria-current={date === today ? "date" : undefined}
                      onClick={() => {
                        if (blocked) return;
                        setFocused(date);
                        onChange(date);
                      }}
                      className={cx(
                        "numeric mx-auto flex h-11 w-full max-w-11 items-center justify-center rounded-field border-2",
                        selected ? "bg-primary font-semibold text-on-primary" : blocked ? "bg-disabled text-on-disabled line-through" : disabled ? "text-on-disabled" : "hover:bg-subtle",
                        date === today && !selected && !outside ? "border-selected-line font-semibold text-primary" : "border-transparent",
                      )}
                    >
                      {format.dayNumber(date)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-label text-muted">{t("legend")}</p>
    </div>
  );
}
