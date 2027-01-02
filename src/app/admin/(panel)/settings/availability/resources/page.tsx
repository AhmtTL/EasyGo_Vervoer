import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { AvailabilityTabs } from "@/components/admin/tabs";
import { ResourceTable } from "@/components/admin/resources";
import { listResources } from "@/server/resources";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";

export const generateMetadata = titled("availability.title");

export default async function Page() {
  await requireStaff();
  const t = await getTranslations();
  const [vehicles, drivers] = await Promise.all([listResources(getDb(), "VEHICLE"), listResources(getDb(), "DRIVER")]);
  return (
    <>
      <PageHeader title={t("availability.title")} subtitle={t("availability.subtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <AvailabilityTabs current="resources" />
      <div className="grid gap-6">
        <section className="grid gap-3">
          <h2 className="text-section">{t("vehicles.title")}</h2>
          <ResourceTable type="VEHICLE" rows={vehicles} />
        </section>
        <section className="grid gap-3">
          <h2 className="text-section">{t("admin.drivers")}</h2>
          <ResourceTable type="DRIVER" rows={drivers} />
        </section>
        <p className="text-muted">{t("availability.resourcesText")}</p>
      </div>
    </>
  );
}
