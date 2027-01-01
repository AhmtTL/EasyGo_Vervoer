import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { PlaceForm } from "@/components/admin/region";

export const generateMetadata = titled("region.addPlace");

export default async function NewPlacePage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("region.addPlace")} back={{ href: "/admin/settings/areas", label: t("settings.region") }} />
      <PlaceForm />
    </>
  );
}
