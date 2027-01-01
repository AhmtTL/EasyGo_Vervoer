"use client";

import { Check, Trash2, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconButton } from "./button";
import { cx } from "./cx";

interface ToastInput {
  message: string;
  kind?: "success" | "removed" | "error";
  action?: { label: string; run: () => void };
}
interface ToastItem extends ToastInput {
  id: number;
}

const icons = { success: [Check, "text-success"], removed: [Trash2, "text-info"], error: [TriangleAlert, "text-danger"] } as const;
const ToastContext = createContext<(toast: ToastInput) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

export function ToastCard({ message, kind = "success", action, onClose }: ToastInput & { onClose: () => void }) {
  const t = useTranslations("common");
  const [Icon, color] = icons[kind];
  return (
    <div className="flex items-center gap-3.5 rounded-card border border-outline bg-elevated py-2 pr-2 pl-4 shadow-dialog">
      <Icon aria-hidden className={cx("size-5 shrink-0", color)} />
      <p className="min-w-0 flex-1 font-semibold">{message}</p>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run();
            onClose();
          }}
          className="min-h-11 rounded-field px-3 font-semibold text-primary hover:bg-subtle"
        >
          {action.label}
        </button>
      )}
      <IconButton icon={X} label={t("close")} onClick={onClose} />
    </div>
  );
}

/** Eylemi veya hatası olan bildirim kendiliğinden kapanmaz; kullanıcı yetişemeyebilir. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const close = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);
  const show = useCallback(
    (toast: ToastInput) => {
      const id = ++nextId.current;
      setItems((current) => [...current.slice(-2), { ...toast, id }]);
      if (!toast.action && toast.kind !== "error") {
        const timer = setTimeout(() => {
          timers.current.delete(timer);
          close(id);
        }, 6000);
        timers.current.add(timer);
      }
    },
    [close],
  );
  useEffect(() => {
    const active = timers.current;
    return () => active.forEach(clearTimeout);
  }, []);
  const region = useMemo(() => items.map((item) => <ToastCard key={item.id} {...item} onClose={() => close(item.id)} />), [items, close]);
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-60 mx-auto grid max-w-md gap-2 *:pointer-events-auto">
        {region}
      </div>
    </ToastContext>
  );
}
