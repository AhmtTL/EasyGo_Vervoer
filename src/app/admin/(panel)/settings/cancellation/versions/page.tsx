import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { RuleVersions } from "@/components/admin/rules";
import { RuleTabs } from "@/components/admin/tabs";
import { Alert } from "@/components/ui/feedback";
import { listPolicies } from "@/server/cancellation-policy";

export const generateMetadata = titled("rules.tabs.versions");

export default async function RuleVersionsPage() {
  await requireStaff();
  const t = await getTranslations();
  const { versions } = await listPolicies(getDb());
  return (
    <>
      <PageHeader title={t("settings.cancellation")} subtitle={t("rules.subtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <RuleTabs current="versions" />
      <div className="grid gap-5">
        <RuleVersions versions={versions} />
        <Alert tone="info" title={t("rules.own")}>
          {t("rules.ownText")}
        </Alert>
      </div>
    </>
  );
}
