"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button";
import type { RideStatusKey } from "@/components/ui/badge";
import { Alert } from "@/components/ui/feedback";
import { Select } from "@/components/ui/select";
import { DetailRow } from "@/components/ui/surface";
import type { Assignment, Conflict, Drive } from "@/domain/planning";
import { useFormat } from "@/i18n/use-format";
import type { PlanningView, RequestDetail, RideRow } from "@/server/requests";

export const rideStatusKey: Record<RideRow["status"], RideStatusKey> = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  IN_PROGRESS: "inProgress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NOT_ACCEPTED: "rejected",
};
export const bookingStatusKey: Record<RequestDetail["status"], RideStatusKey> = {
  PENDING: "pending",
  ALTERNATIVE_PROPOSED: "proposed",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
  DECLINED: "withdrawn",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
};

export function useConflictText() {
  const t = useTranslations("plan.conflicts");
  const format = useFormat();
  return (conflict: Conflict) =>
    t(conflict.kind, {
      resource: conflict.resource,
      ref: conflict.ref ?? "–",
      from: conflict.from ? format.time(conflict.from) : "–",
      to: conflict.to ? format.time(conflict.to) : "–",
    });
}

/** Aracın ve şoförün aynı engeli tek satırda okunur; hiçbir engel gizlenmez. */
export function ConflictAlert({ conflicts, live }: { conflicts: Conflict[]; live?: boolean }) {
  const t = useTranslations("plan");
  const text = useConflictText();
  const ref = conflicts.find((item) => item.ref)?.ref;
  return (
    <Alert tone="danger" live={live} title={ref ? t("collides", { ref }) : t("notPossible")}>
      <ul>
        {[...new Set(conflicts.map(text))].map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Alert>
  );
}

export function PlanningRows({ planning, assigned }: { planning: PlanningView; assigned?: boolean }) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const format = useFormat();
  const text = useConflictText();
  const drive = (value: Drive | null) => (value ? `${common("km", { value: format.number(value.metres / 1000, 1) })}, ${common("minutes", { value: Math.round(value.seconds / 60) })}` : t("unknown"));
  const { previous, next } = planning;
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3">
        {[
          [planning.vehicleId, planning.vehicle],
          [planning.driverId, planning.driver],
        ].map(([id, name]) => {
          const own = planning.conflicts.filter((item) => item.resourceId === id);
          const Icon = own.length ? TriangleAlert : Check;
          return (
            <li key={id} className="flex gap-3">
              <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${own.length ? "text-danger" : "text-success"}`} />
              <span>
                <span className="block font-semibold">{name}</span>
                <span className="block text-label text-muted">{own.length ? [...new Set(own.map(text))].join(" ") : t(assigned ? "assigned" : "free")}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <dl>
        <DetailRow label={t("previous")}>{previous?.ref ? t("until", { ref: previous.ref, time: format.dateTimeCompact(previous.end) }) : t("none")}</DetailRow>
        <DetailRow label={t("next")}>{next?.ref ? t("at", { ref: next.ref, time: format.dateTimeCompact(next.start) }) : t("none")}</DetailRow>
        <DetailRow label={t("approach")}>{drive(planning.approach)}</DetailRow>
        <DetailRow label={t(next ? "onwardNext" : "onwardBase")}>{drive(planning.onward)}</DetailRow>
      </dl>
    </div>
  );
}

/** BR-06: maliyet girilmemişse sonuç uydurulmaz. */
export function CostRows({ planning }: { planning: PlanningView }) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const format = useFormat();
  const { costs } = planning;
  if (!costs?.known) {
    return (
      <div className="grid justify-items-start gap-3">
        <Alert tone="warning" title={t("costsUnknown")}>
          {t(costs ? "costsMissing" : "driveMissing")}
        </Alert>
        {costs && (
          <ButtonLink href="/admin/fares/costs" variant="secondary">
            {t("fillCosts")}
          </ButtonLink>
        )}
      </div>
    );
  }
  return (
    <dl>
      <DetailRow label={t("totalDriven")}>{common("km", { value: format.number(costs.totalMetres / 1000, 1) })}</DetailRow>
      <DetailRow label={t("costs")}>{format.money(costs.totalCents)}</DetailRow>
      <DetailRow label={t("result")} strong>
        {format.money(costs.resultCents)}
      </DetailRow>
    </dl>
  );
}

type Resources = RequestDetail["resources"];

export function AssignmentFields({ resources, value, onChange, planning }: { resources: Resources; value: Assignment; onChange: (value: Assignment) => void; planning?: PlanningView | null }) {
  const t = useTranslations("plan");
  const options = (items: Resources["vehicles"], free: string[] | undefined) => items.map(({ id, name }) => ({ value: id, label: free ? `${name} · ${t(free.includes(id) ? "isFree" : "isBusy")}` : name }));
  return (
    <div className="grid gap-4">
      <Select label={t("car")} value={value.vehicleId} onChange={(vehicleId) => onChange({ ...value, vehicleId })} options={options(resources.vehicles, planning?.freeVehicles)} />
      <Select label={t("driver")} value={value.driverId} onChange={(driverId) => onChange({ ...value, driverId })} options={options(resources.drivers, planning?.freeDrivers)} />
    </div>
  );
}
