import { getTranslations } from "next-intl/server";
import { IncidentReview } from "@/components/admin/cancellations";
import { PageHeader } from "@/components/admin/page-header";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getIncident } from "@/server/cancellations";
import { getDb } from "@/server/db";

export const generateMetadata = titled("incident.title");

export default async function IncidentPage({ params }: PageProps<"/admin/payments/incidents/[id]">) {
  await requireStaff();
  const [t, item] = await Promise.all([getTranslations(), load((await params).id, (id) => getIncident(getDb(), id))]);
  return (
    <>
      <PageHeader title={t(`incident.kinds.${item.kind}`)} subtitle={`${item.ref}, ${item.customer.name}`} back={{ href: "/admin/payments/cancellations", label: t("review.title") }} />
      <IncidentReview item={item} />
    </>
  );
}
