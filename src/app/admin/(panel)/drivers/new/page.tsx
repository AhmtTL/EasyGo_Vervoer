import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceForm } from "@/components/admin/resources";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("drivers.add");

export default async function NewDriverPage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("drivers.add")} back={{ href: "/admin/drivers", label: t("admin.drivers") }} />
      <ResourceForm type="DRIVER" />
    </>
  );
}
