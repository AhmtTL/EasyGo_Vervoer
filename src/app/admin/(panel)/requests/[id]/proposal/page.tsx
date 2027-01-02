import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ProposalForm } from "@/components/admin/proposal-form";
import { load, titled } from "@/components/admin/server";
import { today } from "@/domain/local-time";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { getRequest } from "@/server/requests";

export const generateMetadata = titled("requests.propose");

export default async function ProposalPage({ params }: PageProps<"/admin/requests/[id]/proposal">) {
  await requireStaff();
  const [t, request] = await Promise.all([getTranslations(), load((await params).id, (id) => getRequest(getDb(), currentDrive(), id))]);
  if (request.status !== "PENDING" && request.status !== "ALTERNATIVE_PROPOSED") redirect(`/admin/requests/${request.id}`);
  return (
    <>
      <PageHeader title={t("requests.propose")} subtitle={t("proposal.subtitle")} back={{ href: `/admin/requests/${request.id}`, label: t("requests.title", { ref: request.ref }) }} />
      <ProposalForm request={request} today={today()} />
    </>
  );
}
