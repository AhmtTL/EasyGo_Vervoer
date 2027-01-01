import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceTable } from "@/components/admin/resources";
import { titled } from "@/components/admin/server";
import { ButtonLink } from "@/components/ui/button";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listResources } from "@/server/resources";

export const generateMetadata = titled("admin.drivers");

export default async function DriversPage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("admin.drivers")} subtitle={t("drivers.subtitle")} action={<ButtonLink href="/admin/drivers/new">{t("drivers.add")}</ButtonLink>} />
      <ResourceTable type="DRIVER" rows={await listResources(getDb(), "DRIVER")} />
    </>
  );
}
