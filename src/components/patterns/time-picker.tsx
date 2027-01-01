"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { RadioCards } from "@/components/ui/choice";
import { cx } from "@/components/ui/cx";
import { TextField } from "@/components/ui/field";
import { resolveLocalTime } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";

interface TimeOptionsProps {
  label: ReactNode;
  times: { time: string; taken?: boolean }[];
  value: string | undefined;
  onChange: (time: string) => void;
  hint?: ReactNode;
}

/** Saat düğmeleri. Dolu saatler üstü çizili ve ekran okuyucuda da belirtilir. */
export function TimeOptions({ label, times, value, onChange, hint }: TimeOptionsProps) {
  const t = useTranslations("dateTime");
  const id = useId();
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined} className="min-w-0">
      <legend className="mb-2 text-label font-semibold">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
        {times.map(({ time, taken }) => (
          <label
            key={time}
            className={cx(
              "numeric flex min-h-11 items-center justify-center rounded-field border font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
              taken ? "border-transparent bg-disabled text-on-disabled line-through" : time === value ? "cursor-pointer border-transparent bg-primary text-on-primary" : "cursor-pointer border-outline bg-surface hover:bg-subtle",
            )}
          >
            <input type="radio" name={id} value={time} checked={time === value} disabled={taken} onChange={() => onChange(time)} className="sr-only" />
            {time}
            {taken && <span className="sr-only"> {t("unavailable")}</span>}
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-2 text-label text-muted">
          {hint}
        </p>
      )}
    </fieldset>
  );
}

interface RepeatedTimeProps {
  date: string;
  time: string;
  value: "first" | "second" | undefined;
  onChange: (value: "first" | "second") => void;
}

/** Kış saatine geçişte iki kez yaşanan saat için seçim. */
export function RepeatedTime({ date, time, value, onChange }: RepeatedTimeProps) {
  const t = useTranslations("dateTime");
  const format = useFormat();
  return (
    <div>
      <p className="font-semibold">{t("twice", { time })}</p>
      <p className="mb-2 text-label text-muted">{t("twiceText", { date: format.dateNumeric(date) })}</p>
      <RadioCards
        legend={t("twice", { time })}
        hideLegend
        value={value}
        onChange={onChange}
        options={[
          { value: "first", label: t("first", { time }), hint: t("summer") },
          { value: "second", label: t("second", { time }), hint: t("winter") },
        ]}
      />
    </div>
  );
}

interface LocalTimeFieldProps {
  label: ReactNode;
  date: string;
  time: string;
  onTimeChange: (time: string) => void;
  /** Yalnız kesinleşmiş mutlak an verilir; belirsiz veya geçersiz saatte undefined. */
  onInstant: (instant: string | undefined) => void;
  hint?: ReactNode;
}

/** Yaz/kış saati geçişini ele alan saat alanı: olmayan saat reddedilir, yinelenen saat sorulur. */
export function LocalTimeField({ label, date, time, onTimeChange, onInstant, hint }: LocalTimeFieldProps) {
  const t = useTranslations("dateTime");
  const format = useFormat();
  const [choice, setChoice] = useState<"first" | "second">();
  const result = resolveLocalTime(date, time);

  const change = (next: string) => {
    setChoice(undefined);
    onTimeChange(next);
    const resolved = resolveLocalTime(date, next);
    onInstant(resolved.kind === "valid" ? resolved.instant : undefined);
  };
  const error =
    result.kind === "gap"
      ? t("gap", { date: format.dateNumeric(date), next: result.next })
      : result.kind === "invalid" && time.length >= 5
        ? t("invalid")
        : undefined;

  return (
    <div className="grid gap-3">
      <TextField label={label} value={time} onChange={(event) => change(event.target.value)} inputMode="numeric" maxLength={5} placeholder="14:00" error={error} hint={hint} />
      {result.kind === "ambiguous" && (
        <RepeatedTime
          date={date}
          time={time}
          value={choice}
          onChange={(next) => {
            setChoice(next);
            onInstant(result[next]);
          }}
        />
      )}
    </div>
  );
}
