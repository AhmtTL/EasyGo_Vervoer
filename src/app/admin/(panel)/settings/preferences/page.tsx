import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { PreferencesForm } from "@/components/admin/preferences-form";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("settings.preferences");

export default async function PreferencesPage() {
  await requireStaff();
  const t = await getTranslations("settings");
  return (
    <>
      <PageHeader title={t("preferences")} subtitle={t("preferencesText")} back={{ href: "/admin/settings", label: t("title") }} />
      <PreferencesForm />
    </>
  );
}
