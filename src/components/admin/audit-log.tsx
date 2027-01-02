"use client";

import { useTranslations } from "next-intl";
import { DataTable, FilterChip } from "@/components/ui/controls";
import { useFormat, useRecent } from "@/i18n/use-format";
import type { AuditGroup, AuditRow } from "@/server/audit-view";
import { clock } from "./fares";
import { RecordCard, TableFrame } from "./record-card";
import { useQuery } from "./search-field";

export function AuditFilters() {
  const t = useTranslations("audit.groups");
  const { get, set } = useQuery();
  const groups: (AuditGroup | "all")[] = ["all", "rides", "rights", "resources", "customers", "fares", "region"];
  return (
    <div className="flex flex-wrap gap-2">
      {groups.map((group) => (
        <FilterChip key={group} selected={(get("group") || "all") === group} onToggle={() => set({ group: group === "all" ? "" : group, page: "" })}>
          {t(group)}
        </FilterChip>
      ))}
    </div>
  );
}

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  const t = useTranslations();
  const recent = useRecent();
  const format = useFormat();
  const text = (key: string, value: AuditRow["changes"][number]["after"]): string => {
    if (value === null) return "";
    if (Array.isArray(value)) return value.map((field) => t(`audit.fields.${field}` as "audit.fields.name")).join(", ");
    if (typeof value === "boolean") return t(value ? "forms.on" : "forms.off");
    if (t.has(`availability.settings.${key}` as "availability.title")) return `${t(`availability.settings.${key}` as "availability.title")}: ${value}`;
    if (key === "weekday") return format.weekday(`2027-01-0${3 + Number(value)}`);
    if (key === "pickupAt") return String(value).split(", ").map(format.dateTimeNumeric).join(", ");
    if (key === "reason") return t(`requests.reasons.${value}` as "requests.reasons.OTHER");
    if (key === "kind") return t(`availability.kinds.${value}` as "availability.kinds.CLOSED");
    if (/^(from|to|validFrom|date)$/.test(key) && /^\d{4}-\d\d-\d\d$/.test(String(value))) return format.dateNumeric(String(value));
    if (typeof value === "number") {
      if (key.endsWith("Cents")) return format.money(value);
      if (key.endsWith("MultiplierBps")) return `× ${format.number(value / 10_000, 2)}`;
      if (key.endsWith("Bps")) return `${format.number(value / 100, value % 100 ? 2 : 0)}%`;
      if (/^night(Start|End)Minute$/.test(key)) return clock(value);
      if (key === "freeMinutes") return t("audit.perPeriod", { value });
    }
    if (key === "role") return t(`users.roles.${value}` as "users.roles.OWNER");
    if (key === "passengerCapacity") return t("audit.seats", { count: value });
    if (key === "status") {
      const name = `vehicles.statuses.${value}`;
      return t((t.has(name as "vehicles.title") && value !== "ACTIVE" ? name : `users.statuses.${value}`) as "users.title");
    }
    return String(value);
  };
  const list = (row: AuditRow, side: "before" | "after") => row.changes.map((change) => text(change.key, change[side])).filter(Boolean).join(" · ") || "–";
  const what = (row: AuditRow) => (
    <>
      <span className="block font-semibold">{t(`audit.actions.${row.action}` as "audit.actions.user.disabled")}</span>
      <span className="block break-words">{row.target}</span>
      {row.reason && <span className="block text-label break-words text-muted">{row.reason}</span>}
    </>
  );
  return (
    <TableFrame>
      <DataTable
        caption={t("settings.log")}
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          { key: "time", header: t("audit.time"), cell: (row) => recent(row.at) },
          { key: "who", header: t("audit.who"), cell: (row) => row.actor },
          { key: "what", header: t("audit.what"), cell: what },
          { key: "was", header: t("audit.was"), cell: (row) => list(row, "before") },
          { key: "becomes", header: t("audit.becomes"), cell: (row) => list(row, "after") },
        ]}
        card={(row) => (
          <RecordCard
            title={what(row)}
            rows={[
              [t("audit.time"), recent(row.at)],
              [t("audit.who"), row.actor],
              [t("audit.was"), list(row, "before")],
              [t("audit.becomes"), list(row, "after")],
            ]}
          />
        )}
      />
    </TableFrame>
  );
}
