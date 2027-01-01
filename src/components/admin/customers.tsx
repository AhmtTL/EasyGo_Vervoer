"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { RideStatus, type RideStatusKey } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/controls";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { toLocal } from "@/domain/local-time";
import { localeNames, locales } from "@/i18n/config";
import { useFormat } from "@/i18n/use-format";
import type { CustomerDetail, CustomerRow } from "@/server/customers";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

export function CustomerTable({ rows }: { rows: CustomerRow[] }) {
  const t = useTranslations();
  const format = useFormat();
  const last = (row: CustomerRow) => (row.lastRideAt ? format.dateNumeric(toLocal(row.lastRideAt).date) : t("common.none"));
  const href = (row: CustomerRow) => `/admin/customers/${row.id}`;
  return (
    <TableFrame>
      <DataTable
        caption={t("admin.customers")}
        rows={rows}
        rowKey={(row) => row.id}
        columns={[
          { key: "name", header: t("forms.name"), cell: (row) => <span className="font-semibold break-words">{row.name}</span> },
          { key: "phone", header: t("customers.phone"), cell: (row) => row.phone },
          { key: "rides", header: t("customers.rides"), cell: (row) => row.rides },
          { key: "last", header: t("customers.lastRide"), cell: last },
          { key: "action", header: t("common.action"), cell: (row) => <OpenLink href={href(row)} name={row.name} /> },
        ]}
        card={(row) => (
          <RecordCard
            title={row.name}
            rows={[
              [t("customers.phone"), row.phone],
              [t("customers.rides"), row.rides],
              [t("customers.lastRide"), last(row)],
            ]}
          >
            <OpenLink href={href(row)} name={row.name} block />
          </RecordCard>
        )}
      />
    </TableFrame>
  );
}

const statusKey: Record<CustomerDetail["rides"][number]["status"], RideStatusKey> = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  IN_PROGRESS: "inProgress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NOT_ACCEPTED: "rejected",
};

export function CustomerRides({ rides }: { rides: CustomerDetail["rides"] }) {
  const t = useTranslations("ride");
  const format = useFormat();
  return (
    <TableFrame>
      <DataTable
        caption={t("ride")}
        rows={rides}
        rowKey={(ride) => ride.id}
        columns={[
          { key: "ref", header: t("reference"), cell: (ride) => <span className="font-semibold">{ride.ref}</span> },
          { key: "pickup", header: t("pickup"), cell: (ride) => format.dateTimeNumeric(ride.pickupAt) },
          { key: "status", header: t("statusLabel"), cell: (ride) => <RideStatus status={statusKey[ride.status]} /> },
        ]}
        card={(ride) => (
          <RecordCard
            flat
            title={ride.ref}
            rows={[
              [t("pickup"), format.dateTimeNumeric(ride.pickupAt)],
              [t("statusLabel"), <RideStatus key="status" status={statusKey[ride.status]} />],
            ]}
          />
        )}
      />
    </TableFrame>
  );
}

export function CustomerForm({ customer }: { customer?: CustomerDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [values, setValues] = useState({
    name: customer?.name ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    companyName: customer?.companyName ?? "",
    locale: customer?.locale ?? (locale.toUpperCase() as CustomerDetail["locale"]),
    internalNote: customer?.internalNote ?? "",
  });
  const text = (name: "name" | "email" | "phone" | "companyName" | "internalNote") => ({
    name,
    value: values[name],
    error: fieldError(name),
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });
  const save = async () => {
    const result = await submit({ method: customer ? "PUT" : "POST", path: `/admin/customers${customer ? `/${customer.id}` : ""}`, body: values, revision: customer?.revision });
    if (!result) return;
    toast({ message: t("customers.saved") });
    router.push(`/admin/customers/${result.id}`);
    router.refresh();
  };
  return (
    <Card className="max-w-2xl">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {message && !error?.field && <Alert tone="danger" live title={message} />}
        <TextField label={t("forms.name")} maxLength={120} {...text("name")} />
        <div className="grid gap-5 md:grid-cols-2">
          <TextField type="tel" label={t("forms.phone")} {...text("phone")} />
          <TextField type="email" label={t("forms.email")} {...text("email")} />
          <TextField label={t("customers.company")} hint={t("common.optional")} maxLength={160} {...text("companyName")} />
          <Select
            label={t("customers.language")}
            value={values.locale}
            onChange={(next) => setValues({ ...values, locale: next })}
            options={locales.map((value) => ({ value: value.toUpperCase() as CustomerDetail["locale"], label: localeNames[value] }))}
          />
        </div>
        <div id="notitie">
          <TextArea label={t("customers.note")} hint={t("customers.noteHint")} maxLength={2000} {...text("internalNote")} />
        </div>
        <div className="flex flex-col gap-2 md:flex-row">
          <Button type="submit" loading={pending}>
            {t("common.save")}
          </Button>
          <ButtonLink variant="quiet" href={customer ? `/admin/customers/${customer.id}` : "/admin/customers"}>
            {t("common.cancel")}
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}
