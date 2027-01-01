"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { RouteView } from "@/server/pricing";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

const PAGE = "/admin/fares/routes";

function usePeriod() {
  const t = useTranslations("routes");
  const format = useFormat();
  return (from: string | null, to: string | null) => (from || to ? `${from ? format.dateNumeric(from) : "…"} – ${to ? format.dateNumeric(to) : "…"}` : t("always"));
}

export function RouteTable({ routes, readOnly }: { routes: RouteView[]; readOnly?: boolean }) {
  const t = useTranslations();
  const format = useFormat();
  const period = usePeriod();
  const name = (row: RouteView) => (row.originAreaId === row.destinationAreaId ? t("routes.inside", { place: row.origin }) : `${row.origin} ${row.direction === "BOTH" ? "↔" : "→"} ${row.destination}`);
  const cells = [
    { key: "direction", header: t("routes.direction"), cell: (row: RouteView) => t(`routes.directions.${row.direction}`) },
    { key: "price", header: t("routes.price"), cell: (row: RouteView) => (row.priceCents === null ? t("routes.none") : format.money(row.priceCents)) },
    { key: "period", header: t("routes.period"), cell: (row: RouteView) => period(row.validFrom, row.validTo) },
    { key: "state", header: t("versions.status"), cell: (row: RouteView) => (row.active ? t("forms.on") : `${t("forms.off")}, ${t("routes.standard").toLowerCase()}`) },
  ];
  const href = (row: RouteView) => `${PAGE}/${row.id}`;
  return (
    <TableFrame>
      <DataTable
        caption={t("fares.tabs.routes")}
        rows={routes}
        rowKey={(row) => row.id}
        columns={[
          { key: "name", header: t("routes.route"), cell: (row) => <span className="font-semibold">{name(row)}</span> },
          ...cells,
          ...(readOnly ? [] : [{ key: "action", header: t("common.action"), cell: (row: RouteView) => <OpenLink href={href(row)} name={name(row)} /> }]),
        ]}
        card={(row) => (
          <RecordCard title={name(row)} rows={cells.map((cell) => [cell.header, cell.cell(row)])}>
            {!readOnly && <OpenLink block href={href(row)} name={name(row)} />}
          </RecordCard>
        )}
      />
    </TableFrame>
  );
}

export function AddRoute() {
  const t = useTranslations("routes");
  return (
    <ButtonLink href={`${PAGE}/new`}>
      <Plus aria-hidden className="size-5" />
      {t("add")}
    </ButtonLink>
  );
}

interface RouteFormProps {
  version: { id: string; revision: number };
  areas: { id: string; name: string }[];
  route?: RouteView;
}
export function RouteForm({ version, areas, route }: RouteFormProps) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const period = usePeriod();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [asking, setAsking] = useState(false);
  const [values, setValues] = useState({
    originAreaId: route?.originAreaId,
    destinationAreaId: route?.destinationAreaId,
    direction: route?.direction ?? ("BOTH" as const),
    price: moneyInput(route?.priceCents ?? null, locale),
    active: route?.active ?? true,
    validFrom: route?.validFrom ?? "",
    validTo: route?.validTo ?? "",
  });
  const change = (next: Partial<typeof values>) => setValues({ ...values, ...next });
  const save = async (active = values.active) => {
    const { price, validFrom, validTo, ...rest } = values;
    const body = { ...rest, active, priceCents: price.trim() ? parseMoney(price, locale) : null, validFrom: validFrom || null, validTo: validTo || null };
    const result = await submit(route ? { method: "PUT", path: `/admin/pricing/routes/${route.id}`, body, revision: version.revision } : { method: "POST", path: `/admin/pricing/versions/${version.id}/routes`, body, revision: version.revision });
    setAsking(false);
    if (!result) return;
    toast({ message: t("routes.saved") });
    router.push(PAGE);
    router.refresh();
  };
  const options = areas.map(({ id, name }) => ({ value: id, label: name }));
  const collision = error?.route;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {message && (!error?.field || collision) && (
          <Alert tone="danger" live title={message}>
            {collision && t("routes.overlapText")}
          </Alert>
        )}
        <Card className="grid gap-4 md:grid-cols-2">
          <Select label={t("fares.origin")} options={options} value={values.originAreaId} error={fieldError("originAreaId")} onChange={(originAreaId) => change({ originAreaId })} />
          <Select label={t("fares.destination")} options={options} value={values.destinationAreaId} error={fieldError("destinationAreaId")} onChange={(destinationAreaId) => change({ destinationAreaId })} />
          <Select label={t("routes.direction")} hint={t("routes.bothHint")} options={(["BOTH", "ONE_WAY"] as const).map((value) => ({ value, label: t(`routes.directions.${value}`) }))} value={values.direction} onChange={(direction) => change({ direction })} />
          <TextField
            label={t("routes.priceVat")}
            prefix="€"
            inputMode="decimal"
            maxLength={12}
            hint={t("routes.priceHint")}
            error={error?.fields?.includes("priceCents") ? t("routes.priceError") : undefined}
            value={values.price}
            onChange={(event) => change({ price: event.target.value })}
          />
          <TextField type="date" label={t("routes.validFrom")} hint={t("common.optional")} value={values.validFrom} onChange={(event) => change({ validFrom: event.target.value })} />
          <TextField type="date" label={t("routes.validTo")} hint={t("common.optional")} error={collision ? undefined : fieldError("validTo")} value={values.validTo} onChange={(event) => change({ validTo: event.target.value })} />
          <div className="md:col-span-2">
            <Switch label={t("routes.active")} checked={values.active} onChange={(active) => change({ active })} />
          </div>
          <div className="flex flex-col gap-2 md:col-span-2 md:flex-row">
            <Button type="submit" loading={pending}>
              {t("routes.save")}
            </Button>
            {route?.active && (
              <Button variant="quiet" onClick={() => setAsking(true)}>
                {t("routes.turnOff")}
              </Button>
            )}
            <ButtonLink variant="quiet" href={PAGE}>
              {t("common.cancel")}
            </ButtonLink>
          </div>
        </Card>
      </form>
      <div className="grid gap-5">
        {collision && (
          <Card>
            <h2 className="mb-1 text-section">{t("routes.collides")}</h2>
            <p className="font-semibold">{collision.label}</p>
            <dl>
              <DetailRow label={t("routes.price")}>{format.money(collision.priceCents)}</DetailRow>
              <DetailRow label={t("routes.period")}>{period(collision.from, collision.to)}</DetailRow>
            </dl>
            <ButtonLink block className="mt-3" variant="secondary" href={`${PAGE}/${collision.id}`}>
              {t("routes.openOther")}
            </ButtonLink>
          </Card>
        )}
        <Card>
          <h2 className="mb-2 text-section">{t("fares.how")}</h2>
          <p className="text-muted">{t("routes.how")}</p>
        </Card>
      </div>
      {route && (
        <Dialog
          open={asking}
          onOpenChange={setAsking}
          busy={pending}
          title={t("routes.turnOffTitle")}
          actions={
            <>
              <Button block loading={pending} onClick={() => save(false)}>
                {t("routes.turnOff")}
              </Button>
              <Button block variant="secondary" onClick={() => setAsking(false)}>
                {t("common.back")}
              </Button>
            </>
          }
        >
          {t("routes.turnOffText", { route: `${route.origin} → ${route.destination}` })}
        </Dialog>
      )}
    </div>
  );
}
