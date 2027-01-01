import { getTranslations } from "next-intl/server";
import { AuditFilters, AuditTable } from "@/components/admin/audit-log";
import { PageHeader } from "@/components/admin/page-header";
import { PageFooter, SearchField } from "@/components/admin/search-field";
import { titled } from "@/components/admin/server";
import { Card } from "@/components/ui/surface";
import { AUDIT_PAGE_SIZE, auditGroups, listAudit, type AuditGroup } from "@/server/audit-view";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";

export const generateMetadata = titled("settings.log");

export default async function LogPage({ searchParams }: PageProps<"/admin/settings/log">) {
  await requireStaff();
  const t = await getTranslations();
  const { q, group, page } = await searchParams;
  const current = Math.max(1, Number.parseInt(String(page ?? 1), 10) || 1);
  const { rows, total, pages } = await listAudit(getDb(), {
    search: typeof q === "string" ? q.slice(0, 100) : "",
    group: typeof group === "string" && Object.hasOwn(auditGroups, group) ? (group as AuditGroup) : undefined,
    page: current,
  });
  return (
    <>
      <PageHeader title={t("settings.log")} subtitle={t("audit.subtitle")} back={{ href: "/admin/settings", label: t("settings.title") }} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <SearchField placeholder={t("audit.search")} />
        <AuditFilters />
      </div>
      {rows.length ? (
        <>
          <AuditTable rows={rows} />
          <PageFooter page={current} pages={pages} total={total} size={AUDIT_PAGE_SIZE} />
        </>
      ) : (
        <Card>{t("audit.empty")}</Card>
      )}
    </>
  );
}
