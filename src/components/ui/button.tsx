"use client";

import { Check, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "accent" | "secondary" | "danger" | "quiet";

const base =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-field border px-[calc(1.25rem-1px)] py-2.5 text-center font-semibold transition-colors";
const variants: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed",
  accent: "border-transparent bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed",
  secondary: "border-outline px-5! bg-surface text-ink hover:bg-subtle active:bg-pressed",
  danger: "border-transparent bg-danger text-on-primary hover:bg-danger-hover active:bg-danger-pressed",
  quiet: "border-transparent text-primary hover:bg-subtle active:bg-pressed",
};
const disabledStyle = "border-transparent bg-disabled text-on-disabled";

export const buttonClass = (variant: ButtonVariant = "primary", block = false) => cx(base, variants[variant], block && "w-full");

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  block?: boolean;
  /** Yüklenirken odak korunur, ikinci basış engellenir. */
  loading?: boolean;
  /** Tamamlanan işlem etiketi. */
  done?: ReactNode;
}

export function Button({ variant = "primary", icon: Icon, block, loading, done, disabled, className, children, onClick, type = "button", ...rest }: ButtonProps) {
  const t = useTranslations("common");
  const inactive = loading || Boolean(done);
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-disabled={inactive || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => (inactive ? event.preventDefault() : onClick?.(event))}
      className={cx(
        base,
        block && "w-full",
        disabled ? disabledStyle : done ? "border-transparent bg-success text-on-primary" : variants[variant],
        className,
      )}
    >
      {loading ? <Spinner /> : done ? <Check aria-hidden className="size-5 shrink-0" /> : Icon && <Icon aria-hidden className="size-5 shrink-0" />}
      <span>{loading ? t("wait") : (done ?? children)}</span>
    </button>
  );
}

export function ButtonLink({ variant = "primary", block, className, ...rest }: ComponentProps<typeof Link> & { variant?: ButtonVariant; block?: boolean }) {
  return <Link {...rest} className={cx(buttonClass(variant, block), className)} />;
}

interface IconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  icon: LucideIcon;
  /** Simge düğmesinin erişilebilir adı zorunludur. */
  label: string;
  selected?: boolean;
  loading?: boolean;
}

export function IconButton({ icon: Icon, label, selected, loading, disabled, className, onClick, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      title={label}
      disabled={disabled}
      aria-pressed={selected}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={(event) => (loading ? event.preventDefault() : onClick?.(event))}
      className={cx(
        "inline-flex size-12 shrink-0 items-center justify-center rounded-field border transition-colors",
        disabled
          ? disabledStyle
          : selected
            ? "border-2 border-selected-line bg-selected text-ink"
            : "border-outline bg-surface text-ink hover:bg-subtle active:bg-pressed",
        className,
      )}
    >
      {loading ? <Spinner /> : <Icon aria-hidden className="size-5" />}
    </button>
  );
}

export function FloatingButton({ icon: Icon, children, ...rest }: ComponentProps<"button"> & { icon: LucideIcon }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex min-h-14 items-center gap-2 rounded-pill px-6 font-semibold shadow-menu",
        rest.disabled ? "bg-disabled text-on-disabled" : "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed",
      )}
    >
      <Icon aria-hidden className="size-5" />
      {children}
    </button>
  );
}
