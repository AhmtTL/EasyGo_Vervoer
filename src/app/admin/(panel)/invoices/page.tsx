import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { InvoiceList } from "@/components/admin/payments";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listDocuments, PAGE_SIZE } from "@/server/finance";

export const generateMetadata = titled("admin.invoices");

export default async function InvoicesPage({ searchParams }: PageProps<"/admin/invoices">) {
  await requireStaff();
  const [t, query] = await Promise.all([getTranslations(), searchParams]);
  const text = (name: string) => (typeof query[name] === "string" ? query[name].slice(0, 100) : "");
  const page = Math.max(1, Number.parseInt(text("page"), 10) || 1);
  const type = text("type");
  const { rows, total } = await listDocuments(getDb(), { search: text("q"), type: type === "INVOICE" || type === "RIDE_RECEIPT" || type === "CREDIT_NOTE" ? type : null, month: null, page });
  return (
    <>
      <PageHeader title={t("admin.invoices")} subtitle={t("finance.invoices.subtitle")} />
      <InvoiceList rows={rows} total={total} page={page} size={PAGE_SIZE} />
    </>
  );
}
