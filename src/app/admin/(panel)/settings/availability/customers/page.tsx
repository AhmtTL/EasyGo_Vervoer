import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { AvailabilityTabs } from "@/components/admin/tabs";
import { CustomerSettingsForm } from "@/components/admin/availability";
import { customerSettings } from "@/server/availability";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";

export const generateMetadata = titled("availability.title");

export default async function Page() {
  await requireStaff();
  const t = await getTranslations();
  const settings = await customerSettings(getDb());
  return (
    <>
      <PageHeader title={t("availability.title")} subtitle={t("availability.subtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <AvailabilityTabs current="customers" />
      <CustomerSettingsForm key={settings.revision} settings={settings} />
    </>
  );
}
