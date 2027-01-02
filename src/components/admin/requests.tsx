"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { RouteLabel } from "@/components/patterns/ride";
import { RideStatus } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { DataTable, FilterChip } from "@/components/ui/controls";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/surface";
import { addMonths, startOfMonth } from "@/domain/local-time";
import { useFormat } from "@/i18n/use-format";
import type { RequestRow, RideRow } from "@/server/requests";
import { rideStatusKey } from "./planning";
import { RecordCard, TableFrame } from "./record-card";
import { PageFooter, SearchField, useQuery } from "./search-field";

export function Nothing() {
  const t = useTranslations();
  const query = useQuery();
  return (
    <Card className="mx-auto w-full max-w-sm text-center">
      <Search aria-hidden className="mx-auto mb-3 size-8 text-muted" strokeWidth={1.5} />
      <p className="font-semibold">{t("states.noResults.title")}</p>
      <p className="mb-4 text-muted">{t("states.noResults.text")}</p>
      <Button block onClick={() => query.set({ q: "", state: "", month: "", status: "", type: "", resource: "", page: "" })}>
        {t("requests.clear")}
      </Button>
    </Card>
  );
}

function ReviewLink({ id, ref: reference, primary, block }: { id: string; ref: string; primary: boolean; block?: boolean }) {
  const t = useTranslations();
  return (
    <ButtonLink href={`/admin/requests/${id}`} variant={primary ? "primary" : "secondary"} block={block}>
      {t(primary ? "ride.assess" : "requests.view")}
      <span className="sr-only">: {reference}</span>
    </ButtonLink>
  );
}

const states = ["new", "conflict", "proposed", "passed"] as const;

/** Süzgeç adreste durur; geri dönünce aynı liste açılır. */
export function OpenRequests({ rows, search }: { rows: RequestRow[]; search: string }) {
  const t = useTranslations();
  const format = useFormat();
  const query = useQuery();
  const chosen = query.get("state");
  const wanted = search.toLowerCase();
  const found = rows.filter((row) => !wanted || [row.ref, row.from, row.to, row.customer, row.phone].some((text) => text.toLowerCase().includes(wanted)));
  const visible = found.filter((row) => !chosen || row.state === chosen);
  const route = (row: RequestRow) => (row.rides > 1 ? `${t("requests.rides", { count: row.rides })} · ${row.from}` : <RouteLabel from={row.from} to={row.to} />);
  const status = (row: RequestRow) => (row.state === "passed" ? <span className="font-semibold text-danger">{t("requests.states.passed")}</span> : <span className="grid justify-items-start gap-1">{<RideStatus status={row.state === "proposed" ? "proposed" : "pending"} />}{row.state === "conflict" && <span className="text-label font-semibold text-danger">{t("requests.states.conflict")}</span>}</span>);
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <SearchField placeholder={t("requests.search")} />
        <div className="flex flex-wrap gap-2">
          {states
            .map((state) => ({ state, count: found.filter((row) => row.state === state).length }))
            .filter(({ state, count }) => count > 0 || state === chosen || state === "new")
            .map(({ state, count }) => (
              <FilterChip key={state} selected={chosen === state} onToggle={() => query.set({ state: chosen === state ? "" : state })}>
                {t(`requests.states.${state}`)} ({count})
              </FilterChip>
            ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <Nothing />
      ) : (
        <TableFrame>
          <DataTable
            caption={t("admin.requests")}
            rows={visible}
            rowKey={(row) => row.id}
            columns={[
              { key: "ref", header: t("ride.reference"), cell: (row) => <span className="font-semibold">{row.ref}</span> },
              { key: "route", header: t("ride.ride"), cell: route },
              { key: "pickup", header: t("ride.pickup"), cell: (row) => format.dateTimeNumeric(row.pickupAt) },
              { key: "status", header: t("ride.statusLabel"), cell: status },
              { key: "amount", header: t("ride.amount"), cell: (row) => format.money(row.totalCents) },
              { key: "action", header: t("common.action"), cell: (row) => <ReviewLink id={row.id} ref={row.ref} primary={row.state !== "proposed"} /> },
            ]}
            card={(row) => (
              <RecordCard
                title={row.ref}
                rows={[
                  [t("ride.ride"), route(row)],
                  [t("ride.pickup"), format.dateTimeNumeric(row.pickupAt)],
                  [t("ride.statusLabel"), status(row)],
                  [t("ride.amount"), format.money(row.totalCents)],
                ]}
              >
                <ReviewLink id={row.id} ref={row.ref} primary={row.state !== "proposed"} block />
              </RecordCard>
            )}
          />
        </TableFrame>
      )}
    </>
  );
}

interface AllRidesProps {
  rows: RideRow[];
  total: number;
  page: number;
  size: number;
  today: string;
  resources: { id: string; name: string }[];
}

export function AllRides({ rows, total, page, size, today, resources }: AllRidesProps) {
  const t = useTranslations();
  const format = useFormat();
  const { get, set } = useQuery();
  const months = Array.from({ length: 15 }, (_, index) => addMonths(startOfMonth(today), 2 - index).slice(0, 7));
  const all = { value: "-", label: t("requests.all") };
  const filter = (name: string) => ({ value: get(name) || "-", onChange: (value: string) => set({ [name]: value === "-" ? "" : value, page: "" }) });
  const status = (row: RideRow) => <RideStatus status={row.bookingStatus === "ALTERNATIVE_PROPOSED" ? "proposed" : rideStatusKey[row.status]} />;
  return (
    <>
      <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))] md:items-end">
        <SearchField placeholder={t("requests.search")} />
        <Select label={t("calendar.month")} {...filter("month")} options={[all, ...months.map((value) => ({ value, label: format.monthYear(`${value}-01`) }))]} />
        <Select label={t("ride.statusLabel")} {...filter("status")} options={[all, ...(["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NOT_ACCEPTED"] as const).map((value) => ({ value, label: t(`ride.status.${rideStatusKey[value]}`) }))]} />
        <Select label={t("requests.resource")} {...filter("resource")} options={[all, ...resources.map(({ id, name }) => ({ value: id, label: name }))]} />
      </div>
      {rows.length === 0 ? (
        <Nothing />
      ) : (
        <>
          <TableFrame>
            <DataTable
              caption={t("requests.allRides")}
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "ref", header: t("ride.reference"), cell: (row) => <span className="font-semibold">{row.ref}</span> },
                { key: "route", header: t("ride.ride"), cell: (row) => <RouteLabel from={row.from} to={row.to} /> },
                { key: "pickup", header: t("ride.pickup"), cell: (row) => format.dateTimeNumeric(row.pickupAt) },
                { key: "status", header: t("ride.statusLabel"), cell: status },
                { key: "amount", header: t("ride.amount"), cell: (row) => format.money(row.grossCents) },
                { key: "action", header: t("common.action"), cell: (row) => <ReviewLink id={row.bookingId} ref={row.ref} primary={row.bookingStatus === "PENDING"} /> },
              ]}
              card={(row) => (
                <RecordCard
                  title={row.ref}
                  rows={[
                    [t("ride.ride"), <RouteLabel key="route" from={row.from} to={row.to} />],
                    [t("ride.pickup"), format.dateTimeNumeric(row.pickupAt)],
                    [t("ride.statusLabel"), status(row)],
                    [t("ride.amount"), format.money(row.grossCents)],
                  ]}
                >
                  <ReviewLink id={row.bookingId} ref={row.ref} primary={row.bookingStatus === "PENDING"} block />
                </RecordCard>
              )}
            />
          </TableFrame>
          <PageFooter page={page} pages={Math.ceil(total / size)} total={total} size={size} />
        </>
      )}
    </>
  );
}
