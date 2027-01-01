import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceForm } from "@/components/admin/resources";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("vehicles.add");

export default async function NewVehiclePage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("vehicles.add")} back={{ href: "/admin/vehicles", label: t("vehicles.title") }} />
      <ResourceForm type="VEHICLE" />
    </>
  );
}
