import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { notFound } from "next/navigation";
import { AreaForm } from "@/components/admin/region";
import { listAreas } from "@/server/operations";

export const generateMetadata = titled("region.editArea");

export default async function AreaPage({ params }: PageProps<"/admin/settings/areas/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const { id } = await params;
  const area = (await listAreas(getDb())).find((item) => item.id === id);
  if (!area) notFound();
  return (
    <>
      <PageHeader title={t("region.editArea")} back={{ href: "/admin/settings/areas", label: t("settings.region") }} />
      <AreaForm key={area.revision} area={area} />
    </>
  );
}
