"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { CancellationTierRow } from "@/components/patterns/ride";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { TIER_BOUNDS } from "@/domain/cancellation";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { PolicyPreview, PolicyView } from "@/server/cancellation-policy";
import { DeleteDraft, PublishDraft, SaveProblem } from "./draft-actions";
import { RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

const PAGE = "/admin/settings/cancellation";
const decimals = (bps: number) => (bps % 100 ? 2 : 0);

function useTierRange() {
  const t = useTranslations();
  const format = useFormat();
  return (index: number) => {
    const from = format.money(TIER_BOUNDS[index]!);
    const next = TIER_BOUNDS[index + 1];
    return next === undefined ? t("rules.and", { from }) : t("forms.tierRange", { from, to: format.money(next - 1) });
  };
}

export function RuleDetails({ policy }: { policy: PolicyView }) {
  const t = useTranslations();
  const format = useFormat();
  const range = useTierRange();
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card>
        <h2 className="mb-2 text-section">{t("rules.general")}</h2>
        <dl>
          <DetailRow label={t("rules.allow")}>{t(policy.enabled ? "forms.on" : "forms.off")}</DetailRow>
          <DetailRow label={t("forms.freeUntil")}>{t("rules.freeValue", { minutes: policy.freeMinutes })}</DetailRow>
          <DetailRow label={t("rules.rate")}>{format.number(policy.rateBps / 100, decimals(policy.rateBps))}%</DetailRow>
        </dl>
      </Card>
      <Card>
        <h2 className="mb-2 text-section">{t("rules.tiers")}</h2>
        <dl>
          {policy.capsCents.map((cap, index) => (
            <DetailRow strong key={index} label={`K${index + 1} · ${range(index)}`}>
              {format.money(cap)}
            </DetailRow>
          ))}
        </dl>
      </Card>
      <Card className="lg:col-span-2">
        <h2 className="mb-2 text-section">{t("rules.lowest")}</h2>
        <dl>
          <DetailRow label={t("rules.lowestRate")}>{format.number(policy.rateBps / 100, decimals(policy.rateBps))}%</DetailRow>
          <DetailRow label={t("rules.maximum")}>{t("rules.lowestTier")}</DetailRow>
          <DetailRow label={t("rules.loss")}>{t("rules.lossHint")}</DetailRow>
        </dl>
        <p className="mt-3 text-muted">{t("rules.neverAuto")}</p>
      </Card>
    </div>
  );
}

export function RuleForm({ draft, active }: { draft: PolicyView; active: PolicyView }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const range = useTierRange();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error } = useSubmit();
  const [enabled, setEnabled] = useState(draft.enabled);
  const [minutes, setMinutes] = useState(String(draft.freeMinutes));
  const [rate, setRate] = useState(moneyInput(draft.rateBps, locale));
  const [caps, setCaps] = useState(() => draft.capsCents.map((cap) => moneyInput(cap, locale)));
  const parsed = caps.map((cap) => parseMoney(cap, locale));
  const save = async (then?: string) => {
    // null, şemada hatalı değerdir; okunamayan satır böyle işaretlenir.
    const body = { enabled, freeMinutes: /^\d+$/.test(minutes.trim()) ? Number(minutes) : undefined, rateBps: parseMoney(rate, locale), capsCents: parsed.map((cap) => cap ?? null) };
    if (!(await submit({ method: "PUT", path: `/admin/cancellation-policies/${draft.id}`, body, revision: draft.revision }))) return;
    toast({ message: t("versions.draftSaved") });
    if (then) router.push(then);
    router.refresh();
  };
  const wrong = (key: string) => error?.fields?.includes(key);
  const hint = (index: number) => {
    const [cap, before] = [parsed[index], parsed[index - 1]];
    if (cap === 0) return t("rules.zero");
    if (cap !== undefined && before !== undefined && cap < before) return t("rules.lower");
    return cap === active.capsCents[index] ? t("versions.unchanged") : t("versions.nowActive", { value: format.money(active.capsCents[index]!) });
  };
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
      <Card className="grid gap-4">
        <h2 className="text-section">{t("rules.general")}</h2>
        <div>
          <Switch label={t("rules.allow")} checked={enabled} onChange={setEnabled} />
          <p className="text-muted">{t("rules.allowHint")}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={t("rules.free")} suffix={t("forms.minuteUnit")} inputMode="numeric" maxLength={5} hint={t("forms.freeUntilHint")} error={wrong("freeMinutes") ? t("rules.freeError") : undefined} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          <TextField label={t("rules.rate")} suffix="%" inputMode="decimal" maxLength={6} hint={t("forms.percentageHint")} error={wrong("rateBps") ? t("fares.errors.percentage") : undefined} value={rate} onChange={(event) => setRate(event.target.value)} />
        </div>
      </Card>
      <section className="grid gap-3">
        <h2 className="text-section">{t("rules.tiers")}</h2>
        {caps.map((cap, index) => (
          <CancellationTierRow
            key={index}
            code={`K${index + 1}`}
            range={range(index)}
            value={cap}
            hint={hint(index)}
            error={wrong(`capsCents.${index}`) ? t("forms.tierError", { zero: format.money(0) }) : undefined}
            onChange={(value) => setCaps(caps.with(index, value))}
          />
        ))}
      </section>
      <div className="flex flex-col gap-2 md:flex-row">
        <Button type="submit" loading={pending}>
          {t("versions.saveDraft")}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => save(`${PAGE}/test`)}>
          {t("rules.test")}
        </Button>
        <DeleteDraft kind="policy" draft={draft} />
      </div>
    </form>
  );
}

interface RuleSimulatorProps {
  initial: { grossCents: number; netLossCents: number; preview: PolicyPreview };
  active: PolicyView;
  draft?: PolicyView;
  owner: boolean;
}
export function RuleSimulator({ initial, active, draft, owner }: RuleSimulatorProps) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { submit, pending, message, error } = useSubmit();
  const [preview, setPreview] = useState(initial.preview);
  const [gross, setGross] = useState(moneyInput(initial.grossCents, locale));
  const [loss, setLoss] = useState(moneyInput(initial.netLossCents, locale));
  const compare = async () => {
    const body = { grossCents: parseMoney(gross, locale), netLossCents: parseMoney(loss, locale) };
    const result = await submit<PolicyPreview>({ method: "POST", path: "/admin/cancellation-policies/preview", body });
    if (result) setPreview(result);
  };
  const wrong = (key: string) => (error?.fields?.includes(key) ? t("fares.errors.amount", { min: format.money(0) }) : undefined);
  const side = (result: NonNullable<PolicyPreview["active"]>, title: string, accent?: string) => (
    <Card>
      <h2 className={`text-label font-semibold ${accent ?? "text-muted"}`}>{title}</h2>
      <dl>
        <DetailRow label={t("rules.rateOf", { rate: format.number(result.rateBps / 100, decimals(result.rateBps)), price: format.money(result.grossCents) })}>{format.money(result.rateCents)}</DetailRow>
        <DetailRow label={t("rules.capOf", { tier: result.tierIndex })}>{format.money(result.capCents)}</DetailRow>
        <DetailRow label={t("rules.loss")}>{format.money(result.netLossCents)}</DetailRow>
        {!result.enabled && <DetailRow label={t("rules.allow")}>{t("forms.off")}</DetailRow>}
      </dl>
      <p className={`numeric mt-1 text-heading ${accent ?? ""}`}>{t("rules.limit", { amount: format.money(result.limitCents) })}</p>
    </Card>
  );
  const changes = draft ? draft.capsCents.flatMap((cap, index) => (cap === active.capsCents[index] ? [] : [t("rules.publishChange", { tier: index + 1, from: format.money(active.capsCents[index]!), to: format.money(cap) })])) : [];
  const columns = [
    { key: "price", header: t("rules.price"), cell: (row: PolicyPreview["examples"][number]) => <span className="font-semibold">{format.money(row.grossCents)}</span> },
    { key: "rate", header: t("rules.percentage"), cell: (row: PolicyPreview["examples"][number]) => format.money(row.rateCents) },
    { key: "cap", header: t("rules.tier"), cell: (row: PolicyPreview["examples"][number]) => `K${row.tierIndex}, ${format.money(row.capCents)}` },
    { key: "loss", header: t("rules.loss"), cell: (row: PolicyPreview["examples"][number]) => format.money(row.netLossCents) },
    { key: "limit", header: t("rules.maximum"), cell: (row: PolicyPreview["examples"][number]) => format.money(row.limitCents) },
  ];
  return (
    <div className="grid gap-5">
      <Card>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void compare();
          }}
        >
          {message && !error?.fields && <Alert tone="danger" live title={message} />}
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label={t("rules.price")} prefix="€" inputMode="decimal" maxLength={12} hint={t("forms.amountHint")} error={wrong("grossCents")} value={gross} onChange={(event) => setGross(event.target.value)} />
            <TextField label={t("rules.loss")} prefix="€" inputMode="decimal" maxLength={12} hint={t("rules.lossHint")} error={wrong("netLossCents")} value={loss} onChange={(event) => setLoss(event.target.value)} />
          </div>
          <div>
            <Button type="submit" variant="secondary" loading={pending}>
              {t("fares.calculate")}
            </Button>
          </div>
        </form>
      </Card>
      <div aria-live="polite" className="grid gap-5 md:grid-cols-2">
        {preview.active && side(preview.active, t("versions.activeSide", { number: preview.active.number }))}
        {preview.draft ? side(preview.draft, t("versions.draftSide", { number: preview.draft.number }), "text-primary") : <Card className="text-muted">{t("versions.noDraft")}</Card>}
      </div>
      {preview.shown && (
        <section>
          <h2 className="mb-3 text-section">{t("rules.examplesIn", { number: preview.shown.number })}</h2>
          <TableFrame>
            <DataTable
              caption={t("versions.examples")}
              rows={preview.examples}
              rowKey={(row) => String(row.grossCents)}
              columns={columns}
              card={(row) => <RecordCard title={format.money(row.grossCents)} rows={columns.slice(1).map((column) => [column.header, column.cell(row)])} />}
            />
          </TableFrame>
        </section>
      )}
      <p className="text-muted">{t("rules.neverAuto")}</p>
      {draft && (
        <PublishDraft kind="policy" draft={draft} owner={owner} label={t("rules.publish")} title={t("rules.publishTitle")} after={() => `${PAGE}?published=1`}>
          <p>{t("rules.publishText")}</p>
          {changes.length > 0 && (
            <ul className="numeric">
              {changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          )}
        </PublishDraft>
      )}
    </div>
  );
}

export function RuleVersions({ versions }: { versions: PolicyView[] }) {
  const t = useTranslations();
  const format = useFormat();
  const columns = [
    { key: "from", header: t("versions.validFrom"), cell: (row: PolicyView) => (row.publishedDate ? format.dateNumeric(row.publishedDate) : t("common.none")) },
    { key: "free", header: t("forms.freeUntil"), cell: (row: PolicyView) => t("rules.freeShort", { minutes: row.freeMinutes }) },
    { key: "rate", header: t("rules.percentage"), cell: (row: PolicyView) => `${format.number(row.rateBps / 100, decimals(row.rateBps))}%` },
    { key: "caps", header: "K1 / K2 / K3 / K4", cell: (row: PolicyView) => row.capsCents.map((cap) => format.money(cap)).join(" / ") },
    { key: "by", header: t("versions.by"), cell: (row: PolicyView) => row.by ?? "EasyGo Vervoer" },
    { key: "state", header: t("versions.status"), cell: (row: PolicyView) => t(`versions.states.${row.state}`) },
  ];
  const name = (row: PolicyView) => t("versions.version", { number: row.number });
  return (
    <TableFrame>
      <DataTable
        caption={t("rules.tabs.versions")}
        rows={versions}
        rowKey={(row) => row.id}
        columns={[{ key: "name", header: t("rules.tabs.versions"), cell: (row) => <span className="font-semibold">{name(row)}</span> }, ...columns]}
        card={(row) => <RecordCard title={name(row)} rows={columns.map((column) => [column.header, column.cell(row)])} />}
      />
    </TableFrame>
  );
}
