"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

function Tabs({ label, items, current }: { label: string; items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="mb-5">
      <ul className="flex flex-wrap gap-1">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.href === current ? "page" : undefined}
              className="flex min-h-11 items-center rounded-field border border-transparent px-3.5 text-label font-semibold text-muted hover:bg-pressed aria-[current=page]:border-outline aria-[current=page]:bg-surface aria-[current=page]:text-ink"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const FARES = "/admin/fares";
export function FareTabs({ current }: { current: "fare" | "routes" | "costs" | "versions" }) {
  const t = useTranslations("fares.tabs");
  const href = { fare: FARES, routes: `${FARES}/routes`, costs: `${FARES}/costs`, versions: `${FARES}/versions` };
  return <Tabs label={t("label")} current={href[current]} items={(["fare", "routes", "costs", "versions"] as const).map((key) => ({ href: href[key], label: t(key) }))} />;
}

const RULES = "/admin/settings/cancellation";
export function RuleTabs({ current }: { current: "rules" | "test" | "versions" }) {
  const t = useTranslations("rules.tabs");
  const href = { rules: RULES, test: `${RULES}/test`, versions: `${RULES}/versions` };
  return <Tabs label={t("label")} current={href[current]} items={(["rules", "test", "versions"] as const).map((key) => ({ href: href[key], label: t(key) }))} />;
}

export function RequestTabs({ current }: { current: "open" | "all" }) {
  const t = useTranslations("requests.tabs");
  const href = { open: "/admin/requests", all: "/admin/requests?tab=all" };
  return <Tabs label={t("label")} current={href[current]} items={(["open", "all"] as const).map((key) => ({ href: href[key], label: t(key) }))} />;
}

const PAYMENTS = "/admin/payments";
export function PaymentTabs({ current }: { current: "payments" | "refunds" | "day" }) {
  const t = useTranslations("finance.tabs");
  const href = { payments: PAYMENTS, refunds: `${PAYMENTS}/refunds`, day: `${PAYMENTS}/day` };
  return <Tabs label={t("label")} current={href[current]} items={(["payments", "refunds", "day"] as const).map((key) => ({ href: href[key], label: t(key) }))} />;
}

const HOURS = "/admin/settings/availability";
export function AvailabilityTabs({ current }: { current: "week" | "exceptions" | "resources" | "customers" }) {
  const t = useTranslations("availability.tabs");
  const href = { week: HOURS, exceptions: `${HOURS}/exceptions`, resources: `${HOURS}/resources`, customers: `${HOURS}/customers` };
  return <Tabs label={t("label")} current={href[current]} items={(["week", "exceptions", "resources", "customers"] as const).map((key) => ({ href: href[key], label: t(key) }))} />;
}
