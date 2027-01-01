import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ResourceClosures, ResourceForm } from "@/components/admin/resources";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getResource } from "@/server/resources";

export const generateMetadata = titled("admin.drivers");

export default async function DriverPage({ params }: PageProps<"/admin/drivers/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const resource = await load((await params).id, (id) => getResource(getDb(), id, "DRIVER"));
  return (
    <>
      <PageHeader title={resource.name} back={{ href: "/admin/drivers", label: t("admin.drivers") }} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ResourceForm key={resource.revision} type="DRIVER" resource={resource} />
        <ResourceClosures resource={resource} />
      </div>
    </>
  );
}
