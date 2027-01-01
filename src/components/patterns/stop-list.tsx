"use client";

import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { useToast } from "@/components/ui/toast";

export interface StopItem {
  id: string;
  label: string;
  error?: string;
}

/** Sıralı ara duraklar. Sürükleme gerektirmez; taşıma sonucu duyurulur, silme geri alınabilir. */
export function StopList<T extends StopItem>({ stops, onChange }: { stops: T[]; onChange: (stops: T[]) => void }) {
  const t = useTranslations("address");
  const toast = useToast();
  const [message, setMessage] = useState("");
  const list = useRef<HTMLUListElement>(null);

  const move = (index: number, step: -1 | 1) => {
    const next = [...stops];
    const [stop] = next.splice(index, 1);
    next.splice(index + step, 0, stop!);
    onChange(next);
    setMessage(t("moved", { name: stop!.label, position: index + step + 1 }));
  };
  const remove = (index: number) => {
    const previous = stops;
    onChange(stops.filter((_, item) => item !== index));
    toast({ message: t("removed"), kind: "removed", action: { label: t("undo"), run: () => onChange(previous) } });
    list.current?.focus();
  };

  return (
    <div>
      <ul ref={list} tabIndex={-1} aria-label={t("stops")} className="grid gap-3 outline-none">
        {stops.map((stop, index) => (
          <li key={stop.id} className={cx("rounded-card border bg-surface p-3", stop.error ? "border-danger shadow-[0_0_0_1px_var(--danger)]" : "border-hairline")}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-32 flex-1">
                <p className="text-label text-muted">
                  {t("stop")} {index + 1}
                </p>
                <p className="font-semibold">{stop.label}</p>
              </div>
              <div className="flex gap-2">
                <IconButton icon={ChevronUp} label={t("moveUp", { name: stop.label })} disabled={index === 0} onClick={() => move(index, -1)} />
                <IconButton icon={ChevronDown} label={t("moveDown", { name: stop.label })} disabled={index === stops.length - 1} onClick={() => move(index, 1)} />
                <IconButton icon={Trash2} label={t("remove", { name: stop.label })} onClick={() => remove(index)} />
              </div>
            </div>
            {stop.error && (
              <p role="alert" className="mt-1 text-label text-danger">
                {stop.error}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}
