import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { redirect } from "next/navigation";
import { RuleSimulator } from "@/components/admin/rules";
import { RuleTabs } from "@/components/admin/tabs";
import { listPolicies, previewPolicies } from "@/server/cancellation-policy";

export const generateMetadata = titled("rules.test");

export default async function RulesTestPage() {
  const staff = await requireStaff();
  const t = await getTranslations();
  const input = { grossCents: 15_000, netLossCents: 4000 };
  const [{ active, draft }, preview] = await Promise.all([listPolicies(getDb()), previewPolicies(getDb(), input)]);
  if (!active) redirect("/admin/settings/cancellation");
  return (
    <>
      <PageHeader title={t("rules.test")} subtitle={t("rules.testSubtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <RuleTabs current="test" />
      <RuleSimulator initial={{ ...input, preview }} active={active} draft={draft} owner={staff.role === "OWNER"} />
    </>
  );
}
