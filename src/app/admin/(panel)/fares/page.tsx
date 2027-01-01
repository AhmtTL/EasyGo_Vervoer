import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { DraftButton } from "@/components/admin/draft-actions";
import { HowItWorks, TariffDetails } from "@/components/admin/fares";
import { PriceLines } from "@/components/admin/fare-simulator";
import { FareTabs } from "@/components/admin/tabs";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow } from "@/components/ui/surface";
import { today } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";
import { listAreas } from "@/server/operations";
import { listTariffs, previewPrices } from "@/server/pricing";
import { getLocale } from "next-intl/server";

export const generateMetadata = titled("admin.fares");

export default async function FaresPage() {
  await requireStaff();
  const db = getDb();
  const [t, locale, { active, draft, versions }, areas] = await Promise.all([getTranslations(), getLocale(), listTariffs(db), listAreas(db)]);
  const format = createFormat(locale);
  const [base, core] = [areas.find((area) => area.isBase), areas.find((area) => area.isCore && !area.isBase)];
  const example = (await previewPrices(db, { metres: 20_000, minutes: 30, pickupDate: today(), pickupTime: "12:00", originAreaId: base?.id ?? null, destinationAreaId: core?.id ?? null })).active;
  const planned = versions.filter((version) => version.state === "planned").at(-1);
  return (
    <>
      <PageHeader
        title={t("admin.fares")}
        subtitle={t("fares.subtitle")}
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink variant="secondary" href="/admin/fares/test">
              {t("fares.test")}
            </ButtonLink>
            <DraftButton kind="pricing" exists={Boolean(draft)} />
          </div>
        }
      />
      <FareTabs current="fare" />
      {active ? (
        <div className="grid gap-5">
          <Alert tone="success" title={t("versions.active", { number: active.number })}>
            {t("versions.since", { date: format.dateNumeric(active.effectiveDate!) })}
            {planned && <> {t("versions.planned", { number: planned.number, date: format.dateNumeric(planned.effectiveDate!) })}</>}
          </Alert>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <TariffDetails tariff={active} base={base?.name ?? ""} />
            <div className="grid gap-5">
              {example && (
                <Card>
                  <h2 className="text-section">{t("fares.example")}</h2>
                  <p className="mb-2 text-muted">
                    {base?.name} → {core?.name}
                  </p>
                  <dl>
                    <DetailRow label={t("fares.distanceTime")}>{t("fares.kmMin", { km: 20, minutes: 30 })}</DetailRow>
                    <PriceLines side={example} metres={20_000} />
                    <DetailRow strong label={t("fares.total")}>
                      {format.money(example.result.grossCents)}
                    </DetailRow>
                    <DetailRow label={t("fares.vat", { rate: format.number(example.vatBps / 100, example.vatBps % 100 ? 2 : 0) })}>{format.money(example.result.vatCents)}</DetailRow>
                  </dl>
                </Card>
              )}
              <HowItWorks />
            </div>
          </div>
        </div>
      ) : (
        <Alert tone="danger" title={t("errors.NO_TARIFF")} />
      )}
    </>
  );
}
