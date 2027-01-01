import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { AreaForm } from "@/components/admin/region";

export const generateMetadata = titled("region.addArea");

export default async function NewAreaPage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("region.addArea")} back={{ href: "/admin/settings/areas", label: t("settings.region") }} />
      <AreaForm />
    </>
  );
}
