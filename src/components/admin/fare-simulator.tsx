"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/controls";
import { TextField } from "@/components/ui/field";
import { Alert } from "@/components/ui/feedback";
import { Select } from "@/components/ui/select";
import { Card, DetailRow } from "@/components/ui/surface";
import { parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import type { PreviewInput, PricePreview } from "@/server/pricing";
import { PublishDraft, type DraftRef } from "./draft-actions";
import { RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

type Side = NonNullable<PricePreview["active"]>;

export function PriceLines({ side, metres }: { side: Side; metres: number }) {
  const t = useTranslations();
  const format = useFormat();
  const { result } = side;
  if (result.source === "FIXED") return <DetailRow label={t("fares.fixedPrice")}>{format.money(result.grossCents)}</DetailRow>;
  const km = metres / 1000;
  const extra = [
    ["start", result.lines.startCents],
    ["perMinute", result.lines.timeCents],
    ["perStop", result.lines.stopCents],
    ["waiting", result.lines.waitingCents],
    ["outOfRegion", result.lines.outOfRegionCents],
    ["emptyDrive", result.lines.emptyDriveCents],
  ] as const;
  return (
    <>
      <DetailRow label={`${format.number(km, Number.isInteger(km) ? 0 : 1)} km × ${format.money(side.perKmCents)}`}>{format.money(result.lines.distanceCents)}</DetailRow>
      {extra.map(([key, cents]) => cents > 0 && <DetailRow key={key} label={t(`fares.items.${key}`)}>{format.money(cents)}</DetailRow>)}
      {side.anyFactor && <DetailRow label={result.factor ? t(`fares.items.${result.factor.name}`) : t("fares.factor")}>{result.factor ? `× ${format.number(result.factor.bps / 10_000, 2)}` : t("fares.noFactor")}</DetailRow>}
      {result.minimumApplied && <DetailRow label={t("fares.minimumUsed")}>{format.money(result.grossCents)}</DetailRow>}
    </>
  );
}

interface FareSimulatorProps {
  initial: { input: PreviewInput; preview: PricePreview };
  areas: { id: string; name: string }[];
  draft: (DraftRef & { number: number; effectiveDate: string | null }) | null;
  owner: boolean;
}

export function FareSimulator({ initial, areas, draft, owner }: FareSimulatorProps) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [preview, setPreview] = useState(initial.preview);
  const [input, setInput] = useState({ ...initial.input, km: String(initial.input.metres / 1000), minutes: String(initial.input.minutes) });
  const change = (next: Partial<typeof input>) => setInput({ ...input, ...next });
  const compare = async () => {
    const { km, minutes, pickupDate, pickupTime, originAreaId, destinationAreaId } = input;
    const hundredths = parseMoney(km, locale);
    const body = { metres: hundredths === undefined ? undefined : hundredths * 10, minutes: /^\d+$/.test(minutes) ? Number(minutes) : undefined, pickupDate, pickupTime, originAreaId, destinationAreaId };
    const result = await submit<PricePreview>({ method: "POST", path: "/admin/pricing/preview", body });
    if (result) setPreview(result);
  };
  const OTHER = "other";
  const options = [...areas.map(({ id, name }) => ({ value: id, label: name })), { value: OTHER, label: t("fares.otherPlace") }];
  const place = (key: "originAreaId" | "destinationAreaId") => ({ options, value: input[key] ?? OTHER, onChange: (value: string) => change({ [key]: value === OTHER ? null : value }) });
  const { active, draft: next } = preview;
  const rows = preview.examples.map(({ key, label }, index) => {
    const [now, later] = [active?.examples[index], next?.examples[index]];
    const change = now !== undefined && later !== undefined ? later - now : undefined;
    return {
      key,
      name: t(`fares.examples.${key as "short"}`, { label }),
      now: now === undefined ? "–" : format.money(now),
      later: later === undefined ? "–" : format.money(later),
      difference: change === undefined ? "–" : change === 0 ? t("versions.same") : `${change > 0 ? "+" : "−"} ${format.money(Math.abs(change))}`,
    };
  });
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
          {message && !error?.field && <Alert tone="danger" live title={message} />}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Select label={t("fares.origin")} {...place("originAreaId")} />
            <Select label={t("fares.destination")} {...place("destinationAreaId")} />
            <TextField label={t("fares.distance")} suffix="km" inputMode="decimal" maxLength={8} value={input.km} error={fieldError("metres")} onChange={(event) => change({ km: event.target.value })} />
            <TextField label={t("fares.duration")} suffix="min" inputMode="numeric" maxLength={4} value={input.minutes} error={fieldError("minutes")} onChange={(event) => change({ minutes: event.target.value })} />
            <TextField type="date" label={t("fares.pickupDate")} value={input.pickupDate} error={fieldError("pickupDate")} onChange={(event) => change({ pickupDate: event.target.value })} />
            <TextField type="time" label={t("fares.pickupTime")} value={input.pickupTime} error={fieldError("pickupTime")} onChange={(event) => change({ pickupTime: event.target.value })} />
          </div>
          <div>
            <Button type="submit" variant="secondary" loading={pending}>
              {t("fares.calculate")}
            </Button>
          </div>
        </form>
      </Card>
      <div aria-live="polite" className="grid gap-5 md:grid-cols-2">
        {active && (
          <Card>
            <h2 className="text-label font-semibold text-muted">{t("versions.activeSide", { number: active.number })}</h2>
            <dl>
              <PriceLines side={active} metres={preview.metres} />
            </dl>
            <p className="numeric mt-1 text-heading">{format.money(active.result.grossCents)}</p>
          </Card>
        )}
        {next ? (
          <Card>
            <h2 className="text-label font-semibold text-primary">{t("versions.draftSide", { number: next.number })}</h2>
            <dl>
              <PriceLines side={next} metres={preview.metres} />
            </dl>
            <p className="numeric mt-1 text-heading text-primary">{format.money(next.result.grossCents)}</p>
          </Card>
        ) : (
          <Card className="text-muted">{t("versions.noDraft")}</Card>
        )}
      </div>
      <section>
        <h2 className="mb-3 text-section">{t("versions.examples")}</h2>
        <TableFrame>
          <DataTable
            caption={t("versions.examples")}
            rows={rows}
            rowKey={(row) => row.key}
            columns={[
              { key: "name", header: t("fares.ride"), cell: (row) => <span className="font-semibold">{row.name}</span> },
              { key: "now", header: t("versions.now"), cell: (row) => row.now },
              { key: "later", header: t("versions.states.draft"), cell: (row) => row.later },
              { key: "difference", header: t("versions.difference"), cell: (row) => row.difference },
            ]}
            card={(row) => (
              <RecordCard
                title={row.name}
                rows={[
                  [t("versions.now"), row.now],
                  [t("versions.states.draft"), row.later],
                  [t("versions.difference"), row.difference],
                ]}
              />
            )}
          />
        </TableFrame>
      </section>
      {draft && (
        <PublishDraft kind="pricing" draft={draft} owner={owner && Boolean(draft.effectiveDate)} label={t("fares.publish")} title={t("fares.publishTitle", { number: draft.number })} after={(id) => `/admin/fares/versions/${id}?published=1`}>
          <p>{draft.effectiveDate && t("fares.publishText", { date: format.dateNumeric(draft.effectiveDate) })}</p>
        </PublishDraft>
      )}
      {draft && owner && !draft.effectiveDate && <p className="text-muted">{t("errors.DATE_REQUIRED")}</p>}
    </div>
  );
}
