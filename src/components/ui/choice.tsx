"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ComponentProps, type ReactNode } from "react";
import { IconButton } from "./button";
import { cx } from "./cx";
import { FieldNote } from "./field";
import { Spinner } from "./spinner";

export function Checkbox({ label, error, className, ...input }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode; error?: ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label className={cx("flex min-h-11 items-center gap-3", input.disabled ? "text-on-disabled" : error ? "text-danger" : "cursor-pointer")}>
        <span className="relative flex size-6 shrink-0">
          <input
            {...input}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={cx(
              "peer size-6 appearance-none rounded-check border bg-surface checked:border-primary checked:bg-primary disabled:bg-disabled disabled:checked:border-transparent",
              error ? "border-2 border-danger" : "border-outline hover:border-primary",
            )}
          />
          <Check aria-hidden strokeWidth={3} className="pointer-events-none absolute inset-1 hidden size-4 text-on-primary peer-checked:block peer-disabled:text-on-disabled" />
        </span>
        <span>{label}</span>
      </label>
      {error && (
        <FieldNote id={`${id}-error`} tone="error">
          {error}
        </FieldNote>
      )}
    </div>
  );
}

interface RadioOption<T extends string> {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}

interface RadioCardsProps<T extends string> {
  legend: ReactNode;
  hideLegend?: boolean;
  options: RadioOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  error?: ReactNode;
  className?: string;
}

/** Yerel radyo düğmeleri; ok tuşları ve grup adı tarayıcıdan gelir. */
export function RadioCards<T extends string>({ legend, hideLegend, options, value, onChange, error, className }: RadioCardsProps<T>) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1 text-label font-semibold"}>{legend}</legend>
      <div className={className ?? "grid gap-3"}>
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={cx(
                "flex gap-3 rounded-card border p-4 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                option.disabled ? "border-outline bg-surface text-on-disabled" : "cursor-pointer",
                !option.disabled && (checked ? "border-selected-line bg-selected shadow-[0_0_0_1px_var(--selected-line)]" : error ? "border-danger bg-surface shadow-[0_0_0_1px_var(--danger)]" : "border-outline bg-surface hover:bg-subtle"),
              )}
            >
              <input
                type="radio"
                name={id}
                value={option.value}
                checked={checked}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className={cx(
                  "size-6 shrink-0 appearance-none rounded-pill border-2 outline-none checked:border-primary checked:bg-[radial-gradient(circle,var(--primary)_0_6px,transparent_6.5px)]",
                  error ? "border-danger" : "border-outline",
                )}
              />
              <span className="min-w-0">
                <span className="block font-semibold">{option.label}</span>
                {option.hint && <span className={cx("block text-label", !option.disabled && "text-muted")}>{option.hint}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <FieldNote id={`${id}-error`} tone="error">
          {error}
        </FieldNote>
      )}
    </fieldset>
  );
}

interface SwitchProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  saving?: boolean;
  /** Görünür ama değiştirilemez: zorunlu ayar. */
  readOnly?: boolean;
}

export function Switch({ label, checked, onChange, disabled, saving, readOnly }: SwitchProps) {
  const t = useTranslations("forms");
  return (
    <label className={cx("flex min-h-11 items-center gap-3", disabled && "text-on-disabled")}>
      <span className="flex-1">{label}</span>
      <span aria-live="polite" className="text-label font-semibold text-muted">
        {saving ? t("saving") : checked ? t("on") : t("off")}
      </span>
      <span className="relative flex">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-busy={saving || undefined}
          aria-readonly={readOnly || undefined}
          onChange={(event) => !saving && !readOnly && onChange(event.target.checked)}
          className="peer h-8 w-13 cursor-pointer appearance-none rounded-pill bg-outline transition-colors checked:bg-primary hover:bg-muted checked:hover:bg-primary-hover disabled:cursor-default disabled:bg-disabled"
        />
        <span aria-hidden className="pointer-events-none absolute top-1 left-1 flex size-6 items-center justify-center rounded-pill bg-surface text-primary transition-transform peer-checked:translate-x-5">
          {saving && <Spinner className="size-4" />}
        </span>
      </span>
    </label>
  );
}

interface StepperProps {
  label: ReactNode;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
}

export function Stepper({ label, value, onChange, min = 1, max, hint, error, disabled }: StepperProps) {
  const t = useTranslations("forms");
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={error || hint ? `${id}-message` : undefined}>
      <div className="flex items-center justify-between gap-3">
        <span id={`${id}-label`} className={cx("min-w-0 font-semibold", disabled && "text-on-disabled")}>
          {label}
        </span>
        <span className="flex shrink-0 items-center">
          <IconButton icon={Minus} label={t("fewer")} disabled={disabled || value <= min} onClick={() => onChange(value - 1)} />
          <output aria-live="polite" className={cx("numeric w-12 text-center font-semibold", error ? "text-danger" : disabled && "text-on-disabled")}>
            {value}
          </output>
          <IconButton icon={Plus} label={t("more")} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} />
        </span>
      </div>
      {(error || hint) && (
        <FieldNote id={`${id}-message`} tone={error ? "error" : "default"}>
          {error ?? hint}
        </FieldNote>
      )}
    </div>
  );
}
