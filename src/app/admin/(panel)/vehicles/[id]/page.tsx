import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceClosures, ResourceForm } from "@/components/admin/resources";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getResource } from "@/server/resources";

export const generateMetadata = titled("vehicles.title");

export default async function VehiclePage({ params }: PageProps<"/admin/vehicles/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const resource = await load((await params).id, (id) => getResource(getDb(), id, "VEHICLE"));
  return (
    <>
      <PageHeader title={resource.name} back={{ href: "/admin/vehicles", label: t("vehicles.title") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ResourceForm key={resource.revision} type="VEHICLE" resource={resource} />
        <ResourceClosures resource={resource} />
      </div>
    </>
  );
}
