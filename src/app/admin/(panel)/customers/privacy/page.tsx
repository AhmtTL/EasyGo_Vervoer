import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { PrivacyList } from "@/components/admin/privacy";
import { Forbidden, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listPrivacyRequests } from "@/server/member";

export const generateMetadata = titled("privacyAdmin.title");

export default async function PrivacyPage() {
  const staff = await requireStaff();
  if (staff.role !== "OWNER") return <Forbidden />;
  const t = await getTranslations();
  return (
    <>
      <PageHeader back={{ href: "/admin/customers", label: t("admin.customers") }} title={t("privacyAdmin.title")} subtitle={t("privacyAdmin.text")} />
      <PrivacyList rows={await listPrivacyRequests(getDb())} />
    </>
  );
}
