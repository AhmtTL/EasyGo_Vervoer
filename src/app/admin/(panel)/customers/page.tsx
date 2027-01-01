import { Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CustomerTable } from "@/components/admin/customers";
import { PageHeader } from "@/components/admin/page-header";
import { PageFooter, SearchField } from "@/components/admin/search-field";
import { titled } from "@/components/admin/server";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { requireStaff } from "@/server/auth/staff";
import { listCustomers, PAGE_SIZE } from "@/server/customers";
import { getDb } from "@/server/db";

export const generateMetadata = titled("admin.customers");

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  await requireStaff();
  const t = await getTranslations();
  const { q, page } = await searchParams;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  const current = Math.max(1, Number.parseInt(String(page ?? 1), 10) || 1);
  const { rows, total } = await listCustomers(getDb(), { search, page: current });
  return (
    <>
      <PageHeader title={t("admin.customers")} subtitle={t("customers.subtitle")} action={<ButtonLink href="/admin/customers/new">{t("customers.add")}</ButtonLink>} />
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
