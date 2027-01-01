"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { DatePicker } from "@/components/patterns/date-picker";
import { Button, ButtonLink } from "@/components/ui/button";
import { Stepper, Switch } from "@/components/ui/choice";
import { DataTable, type Column } from "@/components/ui/controls";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { useFormat } from "@/i18n/use-format";
import type { ResourceView } from "@/server/resources";
import { AffectedRides } from "./affected-rides";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

type Type = ResourceView["type"];
const base = (type: Type) => (type === "VEHICLE" ? "/admin/vehicles" : "/admin/drivers");

export function ResourceTable({ type, rows }: { type: Type; rows: ResourceView[] }) {
  const t = useTranslations();
  const vehicle = type === "VEHICLE";
  const state = (row: ResourceView) => (vehicle && row.status === "MAINTENANCE" ? t("vehicles.statuses.MAINTENANCE") : !vehicle && row.now === "free" ? t("resources.driverFree") : t(`resources.state.${row.now}`));
  const href = (row: ResourceView) => `${base(type)}/${row.id}`;
  const name: Column<ResourceView> = { key: "name", header: vehicle ? t("vehicles.car") : t("forms.name"), cell: (row) => <span className="font-semibold break-words">{row.name}</span> };
  const middle: Column<ResourceView>[] = vehicle
    ? [
        { key: "plate", header: t("vehicles.plate"), cell: (row) => row.licensePlate ?? t("common.none") },
        { key: "seats", header: t("vehicles.seats"), cell: (row) => row.passengerCapacity },
      ]
    : [
        { key: "phone", header: t("customers.phone"), cell: (row) => row.phone ?? t("common.none") },
        { key: "today", header: t("drivers.ridesToday"), cell: (row) => row.ridesToday },
      ];
  const details = [...middle, { key: "now", header: t("resources.now"), cell: state }];
  return (
    <TableFrame>
      <DataTable
        caption={vehicle ? t("vehicles.title") : t("admin.drivers")}
        rows={rows}
        rowKey={(row) => row.id}
        columns={[name, ...details, { key: "action", header: t("common.action"), cell: (row) => <OpenLink href={href(row)} name={row.name} /> }]}
        card={(row) => (
          <RecordCard title={row.name} rows={details.map((column) => [column.header, column.cell(row)])}>
            <OpenLink href={href(row)} name={row.name} block />
          </RecordCard>
        )}
      />
    </TableFrame>
  );
}

export function ResourceForm({ type, resource }: { type: Type; resource?: ResourceView }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const vehicle = type === "VEHICLE";
  const [values, setValues] = useState({
    name: resource?.name ?? "",
    phone: resource?.phone ?? "",
    active: resource?.active ?? true,
    licensePlate: resource?.licensePlate ?? "",
    passengerCapacity: resource?.passengerCapacity ?? 4,
    status: resource?.status ?? ("ACTIVE" as const),
    statusNote: resource?.statusNote ?? "",
  });
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  const text = (name: "name" | "phone" | "licensePlate" | "statusNote") => ({
    name,
    value: values[name],
    error: fieldError(name),
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  const save = async (allowDuplicate = false) => {
    const { name, phone, active, licensePlate, passengerCapacity, status, statusNote } = values;
    const body = vehicle ? { type, name, licensePlate, passengerCapacity, status, statusNote } : { type, name, phone, active };
    const result = resource
      ? await submit({ method: "PUT", path: `/admin/resources/${resource.id}`, body, revision: resource.revision })
      : await submit({ method: "POST", path: "/admin/resources", body: { resource: body, allowDuplicate } });
    if (!result) return;
    toast({ message: t(vehicle ? "vehicles.saved" : "drivers.saved") });
    if (!resource) router.push(base(type));
    router.refresh();
  };
  return (
    <div className="grid min-w-0 gap-5">
      {error?.rides && <AffectedRides rides={error.rides} driver={!vehicle} />}
      <Card className="max-w-2xl">
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          {error?.matches ? (
            <div className="grid gap-3">
              <Alert tone="warning" live title={message}>
                {t("drivers.duplicate", { names: error.matches.map((match) => match.name).join(", ") })}
              </Alert>
              <Button variant="secondary" loading={pending} onClick={() => save(true)}>
                {t("drivers.addAnyway")}
              </Button>
            </div>
          ) : (
            message && !error?.field && !error?.rides && <Alert tone="danger" live title={message} />
          )}
          <TextField label={vehicle ? t("vehicles.name") : t("forms.name")} maxLength={vehicle ? 80 : 120} {...text("name")} />
          {vehicle ? (
            <>
              <TextField label={t("vehicles.plate")} hint={t("common.optional")} maxLength={16} autoCapitalize="characters" {...text("licensePlate")} />
              <Stepper label={t("vehicles.seats")} hint={t("vehicles.seatsHint")} error={fieldError("passengerCapacity")} value={values.passengerCapacity} max={60} onChange={(passengerCapacity) => change({ passengerCapacity })} />
              <Select
                label={t("vehicles.status")}
                value={values.status}
                onChange={(status) => change({ status })}
                options={(["ACTIVE", "MAINTENANCE", "OUT_OF_SERVICE"] as const).map((value) => ({ value, label: t(`vehicles.statuses.${value}`) }))}
              />
              <TextField label={t("vehicles.statusNote")} hint={t("common.optional")} maxLength={300} {...text("statusNote")} />
            </>
          ) : (
            <>
              <TextField type="tel" label={t("forms.phone")} hint={t("common.optional")} {...text("phone")} />
              <div>
                <Switch label={t("drivers.active")} checked={values.active} onChange={(active) => change({ active })} />
                <p className="text-label text-muted">{t("drivers.activeHint")}</p>
              </div>
              <p className="text-label text-muted">{t("drivers.noAccount")}</p>
            </>
          )}
          <div className="flex flex-col gap-2 md:flex-row">
            <Button type="submit" loading={pending && !error?.matches}>
              {t("common.save")}
            </Button>
            <ButtonLink variant="quiet" href={base(type)}>
              {t("common.cancel")}
            </ButtonLink>
          </div>
        </form>
      </Card>
    </div>
  );
}

export function ResourceClosures({ resource }: { resource: ResourceView }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const vehicle = resource.type === "VEHICLE";
  const reopen = async (id: string) => {
    if (!(await submit({ method: "DELETE", path: `/admin/blocks/${id}` }))) return;
    toast({ message: t("resources.reopened") });
    router.refresh();
  };
  return (
    <div className="grid gap-5">
      <Card className="grid gap-3">
        <h2 className="text-section">{t(vehicle ? "vehicles.maintenance" : "drivers.leave")}</h2>
        <p className="text-muted">{t("vehicles.maintenanceText")}</p>
        <ButtonLink href={`${base(resource.type)}/${resource.id}/closure`} variant="secondary">
          {t(vehicle ? "vehicles.takeOut" : "drivers.takeOut")}
        </ButtonLink>
      </Card>
      <Card className="grid gap-3">
        <h2 className="text-section">{t("resources.closures")}</h2>
        {message && <Alert tone="danger" live title={message} />}
        {resource.closures.length === 0 && <p className="text-muted">{t("resources.noClosures")}</p>}
        <ul className="grid gap-4">
          {resource.closures.map((closure) => {
            const period = closure.from === closure.to ? format.dateShort(closure.from) : format.range(closure.from, closure.to);
            return (
              <li key={closure.id} className="grid gap-2">
                <div>
                  <p className="numeric font-semibold">{period}</p>
                  <p className="break-words text-muted">{closure.reason}</p>
                </div>
                <Button variant="secondary" loading={pending} onClick={() => reopen(closure.id)} aria-label={`${t("resources.reopen")}: ${period}`}>
                  {t("resources.reopen")}
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

export function ClosureForm({ resource, today }: { resource: ResourceView; today: string }) {
  const t = useTranslations();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const vehicle = resource.type === "VEHICLE";
  const back = `${base(resource.type)}/${resource.id}`;
  const [dateFrom, setFrom] = useState(today);
  const [dateTo, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const close = async () => {
    if (!(await submit({ method: "POST", path: "/admin/blocks", body: { resourceId: resource.id, dateFrom, dateTo, reason } }))) return;
    toast({ message: t("resources.closed") });
    router.push(back);
    router.refresh();
  };
  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void close();
      }}
    >
      {error?.rides ? <AffectedRides rides={error.rides} driver={!vehicle} /> : message && !fieldError("reason") && <Alert tone="danger" live title={message} />}
      <div className="grid max-w-3xl gap-5 md:grid-cols-2">
        {(
          [
            ["from", dateFrom, today],
            ["to", dateTo, dateFrom],
          ] as const
        ).map(([name, value, min]) => (
          <Card key={name} role="group" aria-label={t(`resources.${name}`)}>
            <h2 className="font-semibold">{t(`resources.${name}`)}</h2>
            <p className="numeric mb-3 text-muted" aria-live="polite">
              {format.dateFull(value)}
            </p>
            <DatePicker
              // Son gün başlangıca çekilince takvim de o aya geçer.
              key={name === "to" ? dateFrom : name}
              value={value}
              today={today}
              min={min}
              onChange={(date) => {
                if (name === "to") return setTo(date);
                setFrom(date);
                if (dateTo < date) setTo(date);
              }}
            />
          </Card>
        ))}
      </div>
      <TextField className="max-w-3xl" label={t("resources.reason")} hint={t("resources.reasonHint")} error={fieldError("reason")} value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
      <div className="flex flex-col gap-2 md:flex-row">
        <Button type="submit" loading={pending}>
          {t(vehicle ? "resources.close" : "resources.absent")}
        </Button>
        <ButtonLink variant="secondary" href={back}>
          {t("common.back")}
        </ButtonLink>
      </div>
    </form>
  );
}
