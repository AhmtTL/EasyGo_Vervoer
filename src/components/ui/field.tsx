"use client";

import { Check, Eye, EyeOff, Lock, TriangleAlert, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx";
import { Spinner } from "./spinner";

export interface FieldMessage {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  valid?: ReactNode;
}

/** Etiket, yardım ve hata bağını tek yerde kurar. Hata yardım metninin yerini alır. */
export function useField({ hint, error, valid }: Omit<FieldMessage, "label">, id?: string) {
  const generated = useId();
  const inputId = id ?? generated;
  const message = error ?? valid ?? hint;
  return {
    inputId,
    messageId: message ? `${inputId}-message` : undefined,
    message,
    tone: error ? ("error" as const) : valid ? ("valid" as const) : ("default" as const),
  };
}

export function FieldNote({ id, tone = "default", children }: { id?: string; tone?: "default" | "error" | "valid"; children: ReactNode }) {
  return (
    <p
      id={id}
      role={tone === "error" ? "alert" : undefined}
      className={cx("mt-1 text-label", tone === "error" ? "text-danger" : tone === "valid" ? "text-success" : "text-muted")}
    >
      {children}
    </p>
  );
}

export const frameTone = (tone: "default" | "error" | "valid") =>
  cx(
    tone === "error" && "border-danger shadow-[0_0_0_1px_var(--danger)]",
    tone === "valid" && "border-success shadow-[0_0_0_1px_var(--success)]",
  );

type InputProps = Omit<ComponentProps<"input">, "prefix"> &
  FieldMessage & { icon?: LucideIcon; prefix?: ReactNode; suffix?: ReactNode; loading?: boolean };

export function TextField({ label, hint, error, valid, icon: Icon, prefix, suffix, loading, id, type = "text", className, ...input }: InputProps) {
  const t = useTranslations("common");
  const field = useField({ hint, error, valid }, id);
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return (
    <div className={className}>
      <label htmlFor={field.inputId} className="mb-1 block text-label font-semibold">
        {label}
      </label>
      <div
        className={cx(
          "field-frame flex min-h-12 items-center gap-2 px-3.5",
          frameTone(field.tone),
          input.disabled && "bg-disabled text-on-disabled",
          input.readOnly && "border-transparent bg-disabled",
        )}
      >
        {Icon && <Icon aria-hidden className="size-5 shrink-0 text-muted" />}
        {prefix && <span className="shrink-0 font-semibold text-muted">{prefix}</span>}
        <input
          {...input}
          id={field.inputId}
          type={password && visible ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={field.messageId}
          className="w-full min-w-0 flex-1 self-stretch bg-transparent outline-none placeholder:text-muted disabled:placeholder:text-on-disabled"
        />
        {suffix && <span className="shrink-0 text-label font-semibold text-muted">{suffix}</span>}
        {password && (
          <button type="button" aria-pressed={visible} aria-label={visible ? t("hide") : t("show")} onClick={() => setVisible(!visible)} className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-field">
            {visible ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </button>
        )}
        {loading ? (
          <Spinner className="text-muted" />
        ) : field.tone === "error" ? (
          <TriangleAlert aria-hidden className="size-5 shrink-0 text-danger" />
        ) : field.tone === "valid" ? (
          <Check aria-hidden className="size-5 shrink-0 text-success" />
        ) : (
          input.readOnly && <Lock aria-hidden className="size-5 shrink-0 text-muted" />
        )}
      </div>
      {field.message && (
        <FieldNote id={field.messageId} tone={field.tone}>
          {field.message}
        </FieldNote>
      )}
    </div>
  );
}

export function TextArea({ label, hint, error, id, className, ...input }: ComponentProps<"textarea"> & FieldMessage) {
  const field = useField({ hint, error }, id);
  return (
    <div className={className}>
      <label htmlFor={field.inputId} className="mb-1 block text-label font-semibold">
        {label}
      </label>
      <textarea
        rows={4}
        {...input}
        id={field.inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={field.messageId}
        className={cx("field-frame block min-h-28 w-full px-3.5 py-3 outline-none placeholder:text-muted", frameTone(field.tone))}
      />
      {field.message && (
        <FieldNote id={field.messageId} tone={field.tone}>
          {field.message}
        </FieldNote>
      )}
    </div>
  );
}
