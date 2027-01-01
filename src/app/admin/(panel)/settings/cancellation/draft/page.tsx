import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { redirect } from "next/navigation";
import { RuleForm } from "@/components/admin/rules";
import { listPolicies } from "@/server/cancellation-policy";

export const generateMetadata = titled("settings.cancellation");

export default async function RulesDraftPage() {
  await requireStaff();
  const t = await getTranslations();
  const { active, draft } = await listPolicies(getDb());
  if (!draft || !active) redirect("/admin/settings/cancellation");
  return (
    <>
      <PageHeader title={t("settings.cancellation")} subtitle={t("rules.draftSubtitle", { number: draft.number })} back={{ href: "/admin/settings/cancellation", label: t("settings.cancellation") }} />
      <RuleForm draft={draft} active={active} />
    </>
  );
}
