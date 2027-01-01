import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { notFound, redirect } from "next/navigation";
import { RouteForm } from "@/components/admin/fixed-routes";
import { listAreas } from "@/server/operations";
import { editableTariff } from "@/server/pricing";

export const generateMetadata = titled("routes.editTitle");

export default async function RoutePage({ params }: PageProps<"/admin/fares/routes/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const [version, areas] = await Promise.all([editableTariff(getDb()), listAreas(getDb())]);
  if (!version) redirect("/admin/fares");
  const { id } = await params;
  const route = version.routes.find((item) => item.id === id);
  if (!route) notFound();
  return (
    <>
      <PageHeader title={t("routes.editTitle")} subtitle={t("fares.subtitle")} back={{ href: "/admin/fares/routes", label: t("fares.tabs.routes") }} />
      <RouteForm key={route.id} route={route} version={version} areas={areas.filter((area) => area.active).map(({ id: areaId, name }) => ({ id: areaId, name }))} />
    </>
  );
}
