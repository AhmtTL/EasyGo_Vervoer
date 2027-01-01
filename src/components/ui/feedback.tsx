"use client";

import { Ban, Check, Inbox, Info, Lock, Search, SearchX, TriangleAlert, WifiOff, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { Spinner } from "./spinner";
import { Card } from "./surface";

export type Tone = "info" | "success" | "warning" | "danger";
export const toneStyle: Record<Tone, { icon: LucideIcon; text: string; soft: string }> = {
  info: { icon: Info, text: "text-info", soft: "bg-info-soft" },
  success: { icon: Check, text: "text-success", soft: "bg-success-soft" },
  warning: { icon: TriangleAlert, text: "text-warning", soft: "bg-warning-soft" },
  danger: { icon: TriangleAlert, text: "text-danger", soft: "bg-danger-soft" },
};

/** live: ekrana sonradan gelen uyarılar duyurulur; sayfayla birlikte gelenler duyurulmaz. */
export function Alert({ tone = "info", title, children, live }: { tone?: Tone; title: ReactNode; children?: ReactNode; live?: boolean }) {
  const { icon: Icon, text, soft } = toneStyle[tone];
  return (
    <div role={live ? (tone === "danger" ? "alert" : "status") : undefined} className={cx("flex gap-3 rounded-field p-4", soft)}>
      <Icon aria-hidden className={cx("size-6 shrink-0", text)} />
      <div className="grid min-w-0 gap-0.5">
        <p className="font-semibold">{title}</p>
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}

const panels = {
  empty: [Inbox, "text-muted"],
  noResults: [Search, "text-muted"],
  error: [TriangleAlert, "text-danger"],
  offline: [WifiOff, "text-warning"],
  signedOut: [Lock, "text-warning"],
  forbidden: [Ban, "text-danger"],
  notFound: [SearchX, "text-muted"],
  received: [Check, "text-success"],
  loading: [null, "text-info"],
} satisfies Record<string, [LucideIcon | null, string]>;

export type PanelState = keyof typeof panels;

/** F20 boş, hata, çevrimdışı ve yükleniyor durumları. Eylemler çağıran ekrandan gelir. */
export function StatePanel({ state, actions, headingLevel: Heading = "h2" }: { state: PanelState; actions?: ReactNode; headingLevel?: "h1" | "h2" | "h3" }) {
  const t = useTranslations("states");
  const [Icon, color] = panels[state];
  return (
    <Card className="mx-auto w-full max-w-sm text-center">
      <div role={state === "loading" ? "status" : state === "error" || state === "offline" ? "alert" : undefined}>
        <span className={cx("mb-3 flex justify-center", color)}>{Icon ? <Icon aria-hidden className="size-8" strokeWidth={1.5} /> : <Spinner className="size-8" />}</span>
        <Heading className="text-section">{t(`${state}.title`)}</Heading>
        <p className="mt-2 text-muted">{t(`${state}.text`)}</p>
      </div>
      {actions && <div className="mt-4 grid gap-2">{actions}</div>}
    </Card>
  );
}
