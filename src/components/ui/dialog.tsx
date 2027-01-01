"use client";

import { Check, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog as Primitive } from "radix-ui";
import { useRef, type ReactNode } from "react";
import { IconButton } from "./button";
import { cx } from "./cx";
import { Spinner } from "./spinner";

const tones = {
  info: [Info, "bg-info-soft text-info"],
  success: [Check, "bg-success-soft text-success"],
  warning: [TriangleAlert, "bg-warning-soft text-warning"],
  danger: [X, "bg-danger-soft text-danger"],
} satisfies Record<string, [LucideIcon, string]>;

interface OverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}

/** Pencere düğme yerine durumla açıldığı için açan öğeyi kendimiz hatırlar, kapanınca odağı geri veririz. */
function useFocusReturn() {
  const opener = useRef<Element>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      if (opener.current instanceof HTMLElement) opener.current.focus();
    },
  };
}

const overlay = "fixed inset-0 z-40 bg-[rgb(11_16_32/0.55)]";

/**
 * Masaüstünde ortalı pencere, dar ekranda alttan açılan sayfa. Odak içeride kalır,
 * Escape kapatır ve odak açan öğeye döner. busy iken kapatılamaz.
 */
export function Dialog({ open, onOpenChange, title, children, actions, tone = "info", busy }: OverlayProps & { tone?: keyof typeof tones; busy?: boolean }) {
  const [Icon, color] = tones[tone];
  const focusReturn = useFocusReturn();
  const guard = busy ? (event: Event) => event.preventDefault() : undefined;
  return (
    <Primitive.Root open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <Primitive.Portal>
        <Primitive.Overlay className={overlay} />
        <Primitive.Content
          {...focusReturn}
          onEscapeKeyDown={guard}
          onPointerDownOutside={guard}
          aria-busy={busy || undefined}
          className="fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-auto rounded-t-panel border border-hairline bg-elevated px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-dialog outline-none md:inset-auto md:top-1/2 md:left-1/2 md:w-full md:max-w-md md:-translate-1/2 md:rounded-card md:p-6"
        >
          <span aria-hidden className="mx-auto mb-4 block h-1 w-10 rounded-pill bg-outline md:hidden" />
          <span className={cx("mb-4 hidden size-12 items-center justify-center rounded-pill md:flex", color)}>{busy ? <Spinner /> : <Icon aria-hidden className="size-5" />}</span>
          <Primitive.Title className="text-section">{title}</Primitive.Title>
          <Primitive.Description asChild>
            <div className="mt-2">{children}</div>
          </Primitive.Description>
          {actions && <div className="mt-5 grid gap-2">{actions}</div>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

/** Sağdan açılan ayrıntı paneli; dar ekranda tam ekran. side="left" menüler içindir. */
export function Drawer({ open, onOpenChange, title, children, actions, side = "right" }: OverlayProps & { side?: "left" | "right" }) {
  const t = useTranslations("common");
  const focusReturn = useFocusReturn();
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className={overlay} />
        <Primitive.Content
          {...focusReturn}
          aria-describedby={undefined}
          className={cx(
            "fixed inset-y-0 z-50 flex w-full flex-col gap-4 overflow-auto bg-elevated p-5 shadow-dialog outline-none md:max-w-md md:p-6",
            side === "right" ? "right-0" : "left-0",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <Primitive.Title className="text-section">{title}</Primitive.Title>
            <Primitive.Close asChild>
              <IconButton icon={X} label={t("close")} />
            </Primitive.Close>
          </div>
          {children}
          {actions && <div className="grid gap-2">{actions}</div>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
