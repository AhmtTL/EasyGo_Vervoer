import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CustomerTable } from "@/components/admin/customers";
import { PageHeader } from "@/components/admin/page-header";
import { PageFooter, SearchField } from "@/components/admin/search-field";
import { titled } from "@/components/admin/server";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card } from "@/components/ui/surface";
import { requireStaff } from "@/server/auth/staff";
import { listCustomers, PAGE_SIZE } from "@/server/customers";
import { getDb } from "@/server/db";
import { listPrivacyRequests } from "@/server/member";

export const generateMetadata = titled("admin.customers");

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const staff = await requireStaff();
  const t = await getTranslations();
  const { q, page } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  const current = Math.max(1, Number.parseInt(String(page ?? 1), 10) || 1);
  const { rows, total } = await listCustomers(getDb(), { search, page: current });
  const open = staff.role === "OWNER" ? (await listPrivacyRequests(getDb())).length : 0;
  return (
    <>
      <PageHeader title={t("admin.customers")} subtitle={t("customers.subtitle")} action={<ButtonLink href="/admin/customers/new">{t("customers.add")}</ButtonLink>} />
      {open > 0 && (
        <div className="mb-4">
          <Alert tone="warning" title={t("privacyAdmin.open", { count: open })}>
            <ButtonLink href="/admin/customers/privacy" variant="secondary" className="mt-3">
              {t("privacyAdmin.view")}
            </ButtonLink>
          </Alert>
        </div>
      )}
      <div className="mb-4">
        <SearchField placeholder={t("customers.search")} />
      </div>
      {rows.length ? (
        <>
          <CustomerTable rows={rows} />
          <PageFooter page={current} pages={Math.ceil(total / PAGE_SIZE)} total={total} size={PAGE_SIZE} />
        </>
      ) : (
        <Card className="text-center">
          <Users aria-hidden className="mx-auto mb-3 size-8 text-muted" strokeWidth={1.5} />
          <p className="font-semibold">{search ? t("states.noResults.title") : t("customers.empty")}</p>
          <p className="text-muted">{search ? t("states.noResults.text") : t("customers.emptyText")}</p>
        </Card>
      )}
    </>
  );
}
