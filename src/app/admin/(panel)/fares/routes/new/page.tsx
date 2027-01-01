import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { redirect } from "next/navigation";
import { RouteForm } from "@/components/admin/fixed-routes";
import { listAreas } from "@/server/operations";
import { editableTariff } from "@/server/pricing";

export const generateMetadata = titled("routes.add");

export default async function NewRoutePage() {
  await requireStaff();
  const t = await getTranslations();
  const [version, areas] = await Promise.all([editableTariff(getDb()), listAreas(getDb())]);
  if (!version) redirect("/admin/fares");
  return (
    <>
      <PageHeader title={t("routes.add")} subtitle={t("fares.subtitle")} back={{ href: "/admin/fares/routes", label: t("fares.tabs.routes") }} />
      <RouteForm version={version} areas={areas.filter((area) => area.active).map(({ id: areaId, name }) => ({ id: areaId, name }))} />
    </>
  );
}
