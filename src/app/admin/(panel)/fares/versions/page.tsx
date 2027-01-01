import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { DraftButton } from "@/components/admin/draft-actions";
import { TariffVersions } from "@/components/admin/fares";
import { FareTabs } from "@/components/admin/tabs";
import { listTariffs } from "@/server/pricing";

export const generateMetadata = titled("fares.tabs.versions");

export default async function FareVersionsPage() {
  await requireStaff();
  const t = await getTranslations();
  const { versions, draft } = await listTariffs(getDb());
  return (
    <>
      <PageHeader title={t("admin.fares")} subtitle={t("fares.subtitle")} action={<DraftButton kind="pricing" exists={Boolean(draft)} />} />
      <FareTabs current="versions" />
      <TariffVersions versions={versions} />
    </>
  );
}
