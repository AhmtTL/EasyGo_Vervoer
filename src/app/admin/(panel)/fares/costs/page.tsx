import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { CostsForm } from "@/components/admin/costs-form";
import { FareTabs } from "@/components/admin/tabs";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, DetailRow } from "@/components/ui/surface";
import { estimateCosts } from "@/domain/costs";
import { priceRide } from "@/domain/pricing";
import { createFormat } from "@/i18n/format";
import { currentCosts, listAreas } from "@/server/operations";
import { tariffAt } from "@/server/pricing";
import { getLocale } from "next-intl/server";

export const generateMetadata = titled("fares.tabs.costs");

/** Rapordaki yönteme örnek: 3 km boş gidiş, 45 km yolculu, 45 km boş dönüş, toplam 1 saat 40 dakika. */
const EXAMPLE = { emptyBeforeMetres: 3000, loadedMetres: 45_000, emptyAfterMetres: 45_000, totalSeconds: 6000 };

export default async function CostsPage() {
  await requireStaff();
  const db = getDb();
  const now = new Date();
  const [t, locale, costs, areas, { tariff }] = await Promise.all([getTranslations(), getLocale(), currentCosts(db), listAreas(db), tariffAt(db, now)]);
  const format = createFormat(locale);
  const { grossCents } = priceRide(tariff, { metres: EXAMPLE.loadedMetres, seconds: 2700, pickupAt: now.toISOString() });
  const result = estimateCosts(costs, { ...EXAMPLE, grossCents, vatBps: tariff.vatBps });
  const km = (metres: number) => t("common.km", { value: metres / 1000 });
  return (
    <>
      <PageHeader title={t("admin.fares")} subtitle={t("costs.subtitle")} />
      <FareTabs current="costs" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <CostsForm key={costs.version} costs={costs} perKmCents={tariff.perKmCents} />
          <Card>
            <dl>
              <DetailRow label={t("costs.base")}>{areas.find((area) => area.isBase)?.name}</DetailRow>
              <DetailRow label={t("costs.region")}>{areas.filter((area) => area.isCore).map((area) => area.name).join(", ")}</DetailRow>
            </dl>
            <ButtonLink className="mt-3" variant="secondary" href="/admin/settings/areas">
              {t("costs.manageRegion")}
            </ButtonLink>
          </Card>
        </div>
        <Card>
          <h2 className="mb-2 text-section">{t("fares.example")}</h2>
          <dl>
            <DetailRow label={t("costs.emptyBefore")}>{km(EXAMPLE.emptyBeforeMetres)}</DetailRow>
            <DetailRow label={t("costs.loaded")}>{km(EXAMPLE.loadedMetres)}</DetailRow>
            <DetailRow label={t("costs.emptyAfter")}>{km(EXAMPLE.emptyAfterMetres)}</DetailRow>
            <DetailRow label={t("costs.totalDriven")}>{km(result.totalMetres)}</DetailRow>
            <DetailRow label={t("costs.totalTime")}>{t("costs.hours", { hours: 1, minutes: 40 })}</DetailRow>
            <DetailRow label={t("costs.net")}>{format.money(result.netCents)}</DetailRow>
            {result.known && (
              <>
                <DetailRow label={t("costs.estimate")}>{format.money(result.totalCents)}</DetailRow>
                <DetailRow strong label={t("costs.result")}>
                  {format.money(result.resultCents)}
                </DetailRow>
              </>
            )}
          </dl>
          {!result.known && (
            <div className="my-3">
              <Alert tone="warning" title={t("costs.unknown")}>
                {t("costs.unknownText")}
              </Alert>
            </div>
          )}
          <p className="mt-2 text-muted">{t("costs.once")}</p>
        </Card>
      </div>
    </>
  );
}
