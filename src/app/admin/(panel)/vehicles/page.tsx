import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceTable } from "@/components/admin/resources";
import { titled } from "@/components/admin/server";
import { ButtonLink } from "@/components/ui/button";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listResources } from "@/server/resources";

export const generateMetadata = titled("vehicles.title");

export default async function VehiclesPage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("vehicles.title")} subtitle={t("vehicles.subtitle")} action={<ButtonLink href="/admin/vehicles/new">{t("vehicles.add")}</ButtonLink>} />
      <ResourceTable type="VEHICLE" rows={await listResources(getDb(), "VEHICLE")} />
    </>
  );
}
