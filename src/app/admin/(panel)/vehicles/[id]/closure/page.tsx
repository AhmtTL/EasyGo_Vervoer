import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ClosureForm } from "@/components/admin/resources";
import { load, titled } from "@/components/admin/server";
import { today } from "@/domain/local-time";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getResource } from "@/server/resources";

export const generateMetadata = titled("vehicles.takeOut");

export default async function VehicleClosurePage({ params }: PageProps<"/admin/vehicles/[id]/closure">) {
  await requireStaff();
  const t = await getTranslations("resources");
  const resource = await load((await params).id, (id) => getResource(getDb(), id, "VEHICLE"));
  return (
    <>
      <PageHeader title={t("closeTitle", { name: resource.name })} subtitle={t("closeText")} back={{ href: `/admin/vehicles/${resource.id}`, label: resource.name }} />
      <ClosureForm resource={resource} today={today()} />
    </>
  );
}
