import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { VehicleBase } from "@/components/admin/vehicle-base";
import { ResourceClosures, ResourceForm } from "@/components/admin/resources";
import { load, titled } from "@/components/admin/server";
import type { Locale } from "@/generated/prisma/client";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { visiblePlaces } from "@/server/locations";
import { getResource } from "@/server/resources";

export const generateMetadata = titled("vehicles.title");

export default async function VehiclePage({ params }: PageProps<"/admin/vehicles/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const resource = await load((await params).id, (id) => getResource(getDb(), id, "VEHICLE"));
  const popular = await visiblePlaces(getDb(), (await getLocale()).toUpperCase() as Locale);
  return (
    <>
      <PageHeader title={resource.name} back={{ href: "/admin/vehicles", label: t("vehicles.title") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-5">
          <ResourceForm key={resource.revision} type="VEHICLE" resource={resource} />
          <VehicleBase id={resource.id} label={resource.baseLabel} popular={popular} />
        </div>
        <ResourceClosures resource={resource} />
      </div>
    </>
  );
}
