import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { notFound } from "next/navigation";
import { PublishedNotice, TariffDetails } from "@/components/admin/fares";
import { RouteTable } from "@/components/admin/fixed-routes";
import { ButtonLink } from "@/components/ui/button";
import { listAreas } from "@/server/operations";
import { listTariffs } from "@/server/pricing";

export const generateMetadata = titled("fares.tabs.versions");

export default async function FareVersionPage({ params, searchParams }: PageProps<"/admin/fares/versions/[id]">) {
  await requireStaff();
  const [{ id }, { published }] = await Promise.all([params, searchParams]);
  const t = await getTranslations();
  const [{ versions }, areas] = await Promise.all([listTariffs(getDb()), listAreas(getDb())]);
  const version = versions.find((item) => item.id === id && !item.draft);
  if (!version) notFound();
  return (
    <>
      <PageHeader title={t("versions.version", { number: version.number })} subtitle={t(`versions.states.${version.state}`)} back={{ href: "/admin/fares/versions", label: t("fares.tabs.versions") }} />
      {published && <PublishedNotice tariff={version} />}
      <div className="grid gap-5">
        <TariffDetails tariff={version} base={areas.find((area) => area.isBase)?.name ?? ""} />
        <h2 className="text-section">{t("fares.tabs.routes")}</h2>
        <RouteTable readOnly routes={version.routes} />
        {published && (
          <div>
            <ButtonLink variant="secondary" href="/admin/fares/versions">
              {t("fares.allVersions")}
            </ButtonLink>
          </div>
        )}
      </div>
    </>
  );
}
