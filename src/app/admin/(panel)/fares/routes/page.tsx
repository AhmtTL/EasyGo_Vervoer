import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { AddRoute, RouteTable } from "@/components/admin/fixed-routes";
import { FareTabs } from "@/components/admin/tabs";
import { Alert } from "@/components/ui/feedback";
import { editableTariff } from "@/server/pricing";

export const generateMetadata = titled("fares.tabs.routes");

export default async function RoutesPage() {
  await requireStaff();
  const t = await getTranslations();
  const version = await editableTariff(getDb());
  return (
    <>
      <PageHeader title={t("admin.fares")} subtitle={t("fares.subtitle")} action={<AddRoute />} />
      <FareTabs current="routes" />
      <div className="grid gap-5">
        {version?.draft && (
          <Alert tone="warning" title={t("routes.inDraft")}>
            {t("routes.inDraftText")}
          </Alert>
        )}
        <RouteTable routes={version?.routes ?? []} />
        <Alert tone="info" title={t("routes.empty")}>
          {t("routes.emptyText")}
        </Alert>
      </div>
    </>
  );
}
