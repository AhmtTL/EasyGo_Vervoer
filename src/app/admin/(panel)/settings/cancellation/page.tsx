import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { DraftButton } from "@/components/admin/draft-actions";
import { RuleDetails } from "@/components/admin/rules";
import { RuleTabs } from "@/components/admin/tabs";
import { Alert } from "@/components/ui/feedback";
import { listPolicies } from "@/server/cancellation-policy";

export const generateMetadata = titled("settings.cancellation");

export default async function RulesPage({ searchParams }: PageProps<"/admin/settings/cancellation">) {
  await requireStaff();
  const t = await getTranslations();
  const [{ published }, { active, draft }] = await Promise.all([searchParams, listPolicies(getDb())]);
  return (
    <>
      <PageHeader title={t("settings.cancellation")} subtitle={t("rules.subtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} action={<DraftButton kind="policy" exists={Boolean(draft)} />} />
      <RuleTabs current="rules" />
      {active ? (
        <div className="grid gap-5">
          <Alert tone="success" live={Boolean(published)} title={published ? t("rules.published") : t("versions.active", { number: active.number })}>
            {t("rules.allNew")}
          </Alert>
          <RuleDetails policy={active} />
        </div>
      ) : (
        <Alert tone="danger" title={t("errors.NO_POLICY")} />
      )}
    </>
  );
}
