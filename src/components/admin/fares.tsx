"use client";

import { Check, Clock, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { TariffVersion, TariffView } from "@/server/pricing";
import { DeleteDraft, SaveProblem } from "./draft-actions";
import { RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** F16 sırası. Değer türü: sent, ×katsayı veya yüzde. */
const ITEMS = [
  { key: "start", on: "startEnabled", value: "startCents", kind: "money" },
  { key: "perMinute", on: "perMinuteEnabled", value: "perMinuteCents", kind: "money" },
  { key: "perStop", on: "perStopEnabled", value: "perStopCents", kind: "money" },
  { key: "waiting", on: "waitingEnabled", value: "waitingPerMinuteCents", kind: "money" },
  { key: "night", on: "nightEnabled", value: "nightMultiplierBps", kind: "factor" },
  { key: "weekend", on: "weekendEnabled", value: "weekendMultiplierBps", kind: "factor" },
  { key: "holiday", on: "holidayEnabled", value: "holidayMultiplierBps", kind: "factor" },
  { key: "outOfRegion", on: "outOfRegionEnabled", value: "outOfRegionCents", kind: "money" },
  { key: "emptyDrive", on: "emptyDriveEnabled", value: "emptyDrivePerKmCents", kind: "money" },
  { key: "returnDiscount", on: "returnDiscountEnabled", value: "returnDiscountBps", kind: "percentage" },
] as const;

/** Kapalı kalem €0,00 veya ×1,00 sayılır ve öyle gösterilir. */
export function TariffDetails({ tariff, base }: { tariff: TariffView; base: string }) {
  const t = useTranslations();
  const format = useFormat();
  const value = ({ on, value: key, kind }: (typeof ITEMS)[number]) => {
    const active = tariff[on];
    if (kind === "money") return format.money(active ? tariff[key] : 0);
    if (kind === "factor") return `× ${format.number(active ? tariff[key] / 10_000 : 1, 2)}`;
    return `${format.number(active ? tariff[key] / 100 : 0, active && tariff[key] % 100 ? 2 : 0)}%`;
  };
  return (
    <div className="grid content-start gap-5">
      <Card>
        <h2 className="mb-2 text-section">{t("fares.base")}</h2>
        <dl>
          <DetailRow strong label={t("fares.perKm")}>
            {format.money(tariff.perKmCents)}
          </DetailRow>
          <DetailRow strong label={t("fares.minimum")}>
            {format.money(tariff.minimumCents)}
          </DetailRow>
          <DetailRow strong label={t("fares.inside", { place: base })}>
            {tariff.insideBaseCents === null ? t("routes.standard") : format.money(tariff.insideBaseCents)}
          </DetailRow>
        </dl>
      </Card>
      <Card>
        <h2 className="mb-2 text-section">{t("fares.surcharges")}</h2>
        <dl>
          {ITEMS.map((item) => (
            <DetailRow key={item.key} label={item.key === "night" ? `${t("fares.items.night")}, ${clock(tariff.nightStartMinute)}–${clock(tariff.nightEndMinute)}` : t(`fares.items.${item.key}`)}>
              {t(tariff[item.on] ? "forms.on" : "forms.off")}, {value(item)}
            </DetailRow>
          ))}
        </dl>
      </Card>
    </div>
  );
}

export function HowItWorks() {
  const t = useTranslations("fares");
  return (
    <Card>
      <h2 className="mb-3 text-section">{t("how")}</h2>
      <ul className="grid gap-2">
        {(["howFixed", "howMinimum", "howFactor"] as const).map((key) => (
          <li key={key} className="flex gap-3">
            <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
            {t(key)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Yayından hemen sonra: neyin değiştiği ve neyin korunduğu. */
export function PublishedNotice({ tariff }: { tariff: TariffView }) {
  const t = useTranslations("fares");
  const format = useFormat();
  const date = format.dateNumeric(tariff.effectiveDate!);
  const rows: [typeof Check, string, ReactNode?][] = [
    [Check, t("newPrices", { date }), t("newPricesText", { perKm: format.money(tariff.perKmCents), minimum: format.money(tariff.minimumCents) })],
    [Lock, t("keepRides")],
    [Clock, t("keepQuotes")],
  ];
  return (
    <div className="mb-5 grid gap-5">
      <Alert tone="success" live title={t("published", { number: tariff.number })}>
        {t("startsOn", { date })}
      </Alert>
      <Card>
        <h2 className="mb-3 text-section">{t("changes")}</h2>
        <ul className="grid gap-3">
          {rows.map(([Icon, title, text]) => (
            <li key={title} className="flex gap-3">
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">{title}</p>
                {text && <p className="text-muted">{text}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

type NumberKey = (typeof ITEMS)[number]["value"] | "perKmCents" | "minimumCents" | "insideBaseCents";

export function TariffForm({ draft, active, base, today }: { draft: TariffView; active: TariffView; base: string; today: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [flags, setFlags] = useState(() => Object.fromEntries(ITEMS.map(({ on }) => [on, draft[on]])) as Record<(typeof ITEMS)[number]["on"], boolean>);
  const [texts, setTexts] = useState(() => {
    const entries = ITEMS.map(({ value, kind }) => [value, moneyInput(kind === "factor" ? draft[value] / 100 : draft[value], locale)]);
    for (const key of ["perKmCents", "minimumCents", "insideBaseCents"] as const) entries.push([key, moneyInput(draft[key], locale)]);
    return Object.fromEntries(entries) as Record<NumberKey, string>;
  });
  const [night, setNight] = useState({ nightStartMinute: clock(draft.nightStartMinute), nightEndMinute: clock(draft.nightEndMinute) });
  const [effectiveDate, setDate] = useState(draft.effectiveDate ?? "");

  const minute = (value: string) => (/^\d\d:\d\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : undefined);
  // Okunamayan değer gönderilmez; sunucu o alanı eksik sayar ve işaretler.
  const body = () => {
    const values: Record<string, unknown> = { ...flags, effectiveDate, nightStartMinute: minute(night.nightStartMinute), nightEndMinute: minute(night.nightEndMinute) };
    for (const key of ["perKmCents", "minimumCents"] as const) values[key] = parseMoney(texts[key], locale);
    values.insideBaseCents = texts.insideBaseCents.trim() ? parseMoney(texts.insideBaseCents, locale) : null;
    for (const { value, kind } of ITEMS) {
      const parsed = parseMoney(texts[value], locale);
      values[value] = parsed !== undefined && kind === "factor" ? parsed * 100 : parsed;
    }
    return values;
  };
  const save = async (then?: string) => {
    if (!(await submit({ method: "PUT", path: `/admin/pricing/versions/${draft.id}`, body: body(), revision: draft.revision }))) return;
    toast({ message: t("versions.draftSaved") });
    if (then) router.push(then);
    router.refresh();
  };
  const wrong = (key: string, text: string) => (error?.fields?.includes(key) ? text : undefined);
  const field = (key: NumberKey) => ({ inputMode: "decimal" as const, maxLength: 12, value: texts[key], onChange: (event: { target: { value: string } }) => setTexts({ ...texts, [key]: event.target.value }) });
  const now = (key: "perKmCents" | "minimumCents" | "insideBaseCents") =>
    active[key] === draft[key] ? t("versions.unchanged") : t("versions.nowActive", { value: active[key] === null ? t("routes.standard") : format.money(active[key]) });

  return (
    <form
      noValidate
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {message ? (
        <SaveProblem error={error} message={message} />
      ) : (
        <Alert tone="warning" title={t("versions.isDraft")}>
          {t("versions.isDraftText", { number: active.number })}
        </Alert>
      )}
      <Card>
        <h2 className="mb-3 text-section">{t("fares.base")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <TextField label={t("fares.perKm")} prefix="€" hint={now("perKmCents")} error={wrong("perKmCents", t("fares.errors.amount", { min: format.money(0) }))} {...field("perKmCents")} />
          <TextField label={t("fares.minimum")} prefix="€" hint={now("minimumCents")} error={wrong("minimumCents", t("fares.errors.amount", { min: format.money(0) }))} {...field("minimumCents")} />
          <TextField label={t("fares.inside", { place: base })} prefix="€" hint={texts.insideBaseCents ? now("insideBaseCents") : t("fares.insideEmpty")} error={wrong("insideBaseCents", t("routes.priceError"))} {...field("insideBaseCents")} />
        </div>
      </Card>
      <div className="grid items-start gap-5 md:grid-cols-2">
        {ITEMS.map(({ key, on, value, kind }) => (
          <Card key={key}>
            <Switch label={t(`fares.items.${key}`)} checked={flags[on]} onChange={(checked) => setFlags({ ...flags, [on]: checked })} />
            <p className="mt-1 text-muted">{t(`fares.hints.${key}`)}</p>
            {/* Kapalı kalemde de hata varsa alan açılır; gizli bir değer kaydı sessizce engellemez. */}
            {(flags[on] || error?.fields?.includes(value)) && (
              <div className="mt-3 grid gap-3">
                <TextField
                  label={t(kind === "money" ? "fares.amount" : `fares.${kind}`)}
                  aria-label={`${t(`fares.items.${key}`)}: ${t(kind === "money" ? "fares.amount" : `fares.${kind}`)}`}
                  prefix={kind === "money" ? "€" : kind === "factor" ? "×" : undefined}
                  suffix={kind === "percentage" ? "%" : undefined}
                  hint={kind === "factor" ? t("fares.factorHint") : undefined}
                  error={wrong(value, kind === "money" ? t("fares.errors.amount", { min: format.money(0) }) : t(`fares.errors.${kind}`))}
                  {...field(value)}
                />
                {key === "night" && (
                  <div className="grid grid-cols-2 gap-3">
                    <TextField type="time" label={t("fares.from")} value={night.nightStartMinute} error={wrong("nightStartMinute", t("fares.errors.time"))} onChange={(event) => setNight({ ...night, nightStartMinute: event.target.value })} />
                    <TextField type="time" label={t("fares.until")} value={night.nightEndMinute} error={wrong("nightEndMinute", t("fares.errors.time"))} onChange={(event) => setNight({ ...night, nightEndMinute: event.target.value })} />
                  </div>
                )}
                {key === "holiday" && (
                  <Button variant="secondary" disabled={pending} onClick={() => save("/admin/fares/holidays")}>
                    {t("holidays.manage")}
                  </Button>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
      <Card className="grid gap-4">
        <h2 className="text-section">{t("fares.when")}</h2>
        <TextField type="date" className="max-w-sm" label={t("fares.effectiveDate")} hint={t("fares.effectiveHint")} min={today} value={effectiveDate} error={fieldError("effectiveDate")} onChange={(event) => setDate(event.target.value)} />
        <div className="flex flex-col gap-2 md:flex-row">
          <Button type="submit" loading={pending}>
            {t("versions.saveDraft")}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={() => save("/admin/fares/test")}>
            {t("fares.test")}
          </Button>
          <DeleteDraft kind="pricing" draft={draft} />
        </div>
      </Card>
    </form>
  );
}

export function TariffVersions({ versions }: { versions: TariffVersion[] }) {
  const t = useTranslations();
  const format = useFormat();
  const name = (row: TariffVersion) => t("versions.version", { number: row.number });
  const cells: { key: string; header: string; cell: (row: TariffVersion) => ReactNode }[] = [
    { key: "from", header: t("versions.validFrom"), cell: (row) => (row.effectiveDate ? format.dateNumeric(row.effectiveDate) : t("common.none")) },
    { key: "km", header: t("fares.perKmShort"), cell: (row) => format.money(row.perKmCents) },
    { key: "minimum", header: t("fares.minimumShort"), cell: (row) => format.money(row.minimumCents) },
    { key: "by", header: t("versions.by"), cell: (row) => row.by ?? "EasyGo Vervoer" },
    { key: "state", header: t("versions.status"), cell: (row) => t(`versions.states.${row.state}`) },
  ];
  const open = (row: TariffVersion, block?: boolean) => (
    <ButtonLink variant="secondary" block={block} href={row.draft ? "/admin/fares/draft" : `/admin/fares/versions/${row.id}`}>
      {t("versions.view")}
      <span className="sr-only">: {name(row)}</span>
    </ButtonLink>
  );
  return (
    <TableFrame>
      <DataTable
        caption={t("fares.tabs.versions")}
        rows={versions}
        rowKey={(row) => row.id}
        columns={[{ key: "name", header: t("fares.tabs.versions"), cell: (row) => <span className="font-semibold">{name(row)}</span> }, ...cells, { key: "action", header: t("common.action"), cell: (row) => open(row) }]}
        card={(row) => (
          <RecordCard title={name(row)} rows={cells.map((cell) => [cell.header, cell.cell(row)])}>
            {open(row, true)}
          </RecordCard>
        )}
      />
    </TableFrame>
  );
}
