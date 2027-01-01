import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { PlaceList, RegionReview } from "@/components/admin/region";
import { OpenLink } from "@/components/admin/record-card";
import { ButtonLink } from "@/components/ui/button";
import { Card, DetailRow } from "@/components/ui/surface";
import { createFormat } from "@/i18n/format";
import { currentOperation, listAreas, listPlaces } from "@/server/operations";
import { tariffAt } from "@/server/pricing";
import { getLocale } from "next-intl/server";

export const generateMetadata = titled("settings.region");

export default async function AreasPage() {
  await requireStaff();
  const db = getDb();
  const [t, locale, areas, places, operation, { tariff }] = await Promise.all([getTranslations(), getLocale(), listAreas(db), listPlaces(db), currentOperation(db), tariffAt(db, new Date())]);
  const core = new Intl.ListFormat(locale).format(areas.filter((area) => area.isCore && area.active).map((area) => area.name));
  const state = (area: (typeof areas)[number]) => [area.isBase && t("region.base"), area.isCore && t("region.core"), !area.active && t("forms.off"), !area.settlements.length && `${t("region.codes")}: ${t("common.none")}`].filter(Boolean).join(" · ");
  return (
    <>
      <PageHeader title={t("settings.region")} subtitle={t("region.subtitle", { places: core })} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <Card>
            <h2 className="mb-2 text-section">{t("region.title")}</h2>
            <dl>
              <DetailRow label={t("region.base")}>{core}</DetailRow>
              <DetailRow label={t("region.destinations")}>{t("region.country")}</DetailRow>
              <DetailRow label={t("region.surcharge")}>
                {t(tariff.outOfRegionEnabled ? "forms.on" : "forms.off")}, {createFormat(locale).money(tariff.outOfRegionEnabled ? tariff.outOfRegionCents : 0)}
              </DetailRow>
            </dl>
            <p className="mb-2 text-label text-muted">{t("region.surchargeHint")}</p>
            <RegionReview revision={operation.version} value={operation.reviewOutOfRegion} />
          </Card>
          <Card>
            <h2 className="text-section">{t("region.areas")}</h2>
            <p className="text-muted">{t("region.areasHint")}</p>
            <ul className="my-2 divide-y divide-hairline">
              {areas.map((area) => (
                <li key={area.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold break-words">{area.name}</p>
                    <p className="text-label text-muted">{state(area)}</p>
                  </div>
                  <OpenLink href={`/admin/settings/areas/${area.id}`} name={area.name} />
                </li>
              ))}
            </ul>
            <ButtonLink variant="secondary" href="/admin/settings/areas/new">
              {t("region.addArea")}
            </ButtonLink>
          </Card>
        </div>
        <Card>
          <h2 className="text-section">{t("region.places")}</h2>
          <p className="text-muted">{t("region.placesHint")}</p>
          <PlaceList places={places} />
          <ButtonLink className="mt-2" variant="secondary" href="/admin/settings/areas/places/new">
            {t("region.addPlace")}
          </ButtonLink>
        </Card>
      </div>
    </>
  );
}
