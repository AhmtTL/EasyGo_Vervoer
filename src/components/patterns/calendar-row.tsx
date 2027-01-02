"use client";

import { ArrowLeftRight, Ban, CarFront, Check, ChevronRight, Clock, Flag, TriangleAlert, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cx } from "@/components/ui/cx";
import { useFormat } from "@/i18n/use-format";

export const kinds = {
  confirmed: [Check, "border-success bg-success-soft", "text-success"],
  pending: [Clock, "border-dashed border-warning bg-warning-soft", "text-warning"],
  hold: [ArrowLeftRight, "border-dashed border-info bg-info-soft", "text-info"],
  proposed: [ArrowLeftRight, "border-dashed border-info bg-info-soft", "text-info"],
  inProgress: [CarFront, "border-info bg-info-soft", "text-info"],
  completed: [Flag, "border-outline bg-subtle", "text-muted"],
  cancelled: [X, "border-danger bg-danger-soft", "text-danger"],
  conflict: [TriangleAlert, "border-dashed border-danger bg-danger-soft", "text-danger"],
  blocked: [Ban, "border-dashed border-outline bg-subtle hatched", "text-muted"],
  buffer: [Clock, "border-dashed border-outline bg-subtle hatched", "text-muted"],
} satisfies Record<string, [LucideIcon, string, string]>;

export type CalendarKind = keyof typeof kinds;
/** Veri sunucuda role göre süzülmüş gelir; bileşen satır gizlemez. */
export interface CalendarItem {
  id: string;
  kind: CalendarKind;
  start: string;
  end: string;
  /** Referans numarası veya tür adı */
  title: string;
  detail?: string;
  /** Tür adının yerine görünen durum */
  label?: string;
}

export function AgendaRow({ item, onSelect, href }: { item: CalendarItem; onSelect?: (item: CalendarItem) => void; href?: string }) {
  const t = useTranslations("calendar");
  const format = useFormat();
  const [Icon, , color] = kinds[item.kind];
  const soft = { confirmed: "bg-success-soft", pending: "bg-warning-soft", hold: "bg-info-soft", proposed: "bg-info-soft", inProgress: "bg-info-soft", cancelled: "bg-danger-soft", conflict: "bg-danger-soft", completed: "bg-subtle", blocked: "bg-subtle", buffer: "bg-subtle" }[item.kind];
  const content = (
    <>
      <Icon aria-hidden className={cx("size-5 shrink-0", color)} />
      <span className="min-w-0 flex-1">
        <span className="numeric block font-semibold">
          {format.time(item.start)}–{format.time(item.end)} · {item.title}
        </span>
        <span className="block text-label">{[item.label ?? t(`kind.${item.kind}`), item.detail].filter((part) => part && part !== item.title).join(" · ")}</span>
      </span>
      {(onSelect || href) && <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />}
    </>
  );
  const style = cx("flex min-h-16 w-full items-center gap-3 rounded-card px-4 py-3 text-left", soft);
  if (href) {
    return (
      <Link href={href} className={style}>
        {content}
      </Link>
    );
  }
  return onSelect ? (
    <button type="button" onClick={() => onSelect(item)} className={style}>
      {content}
    </button>
  ) : (
    <div className={style}>{content}</div>
  );
}
