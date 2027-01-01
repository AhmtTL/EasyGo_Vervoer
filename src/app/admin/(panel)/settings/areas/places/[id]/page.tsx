import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { notFound } from "next/navigation";
import { PlaceForm } from "@/components/admin/region";
import { listPlaces } from "@/server/operations";

export const generateMetadata = titled("region.editPlace");

export default async function PlacePage({ params }: PageProps<"/admin/settings/areas/places/[id]">) {
  await requireStaff();
  const t = await getTranslations();
  const { id } = await params;
  const place = (await listPlaces(getDb())).find((item) => item.id === id);
  if (!place) notFound();
  return (
    <>
      <PageHeader title={t("region.editPlace")} back={{ href: "/admin/settings/areas", label: t("settings.region") }} />
      <PlaceForm key={place.revision} place={place} />
    </>
  );
}
