"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import type { CostRates } from "@/domain/costs";
import { moneyInput, parseMoney } from "@/i18n/format";
import { useFormat } from "@/i18n/use-format";
import { SaveProblem } from "./draft-actions";
import { useSubmit } from "./use-submit";

const keys = ["perKmCents", "perHourCents", "extraPerRideCents"] as const;

export function CostsForm({ costs, perKmCents }: { costs: CostRates & { version: number }; perKmCents: number }) {
  const t = useTranslations();
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error } = useSubmit();
  const [texts, setTexts] = useState(() => Object.fromEntries(keys.map((key) => [key, moneyInput(costs[key], locale)])) as Record<(typeof keys)[number], string>);
  const save = async () => {
    // Boş maliyet "bilinmiyor" demektir; sıfır sayılmaz.
    const body = Object.fromEntries(keys.map((key) => [key, texts[key].trim() ? parseMoney(texts[key], locale) : null]));
    if (!(await submit({ method: "PUT", path: "/admin/costs", body, revision: costs.version }))) return;
    toast({ message: t("costs.saved") });
    router.refresh();
  };
  const field = (key: (typeof keys)[number]) => ({
    prefix: "€",
    inputMode: "decimal" as const,
    maxLength: 12,
    value: texts[key],
    error: error?.fields?.includes(key) ? t("fares.errors.amount", { min: format.money(0) }) : undefined,
    onChange: (event: { target: { value: string } }) => setTexts({ ...texts, [key]: event.target.value }),
  });
  return (
    <Card>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 className="text-section">{t("costs.title")}</h2>
        {!error?.fields && <SaveProblem error={error} message={message} />}
        <TextField label={t("costs.perKm")} hint={t("costs.perKmHint", { price: format.money(perKmCents) })} {...field("perKmCents")} />
        <TextField label={t("costs.perHour")} {...field("perHourCents")} />
        <TextField label={t("costs.extra")} hint={`${t("costs.extraHint")} · ${t("common.optional")}`} {...field("extraPerRideCents")} />
        <div>
          <Button type="submit" loading={pending}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
