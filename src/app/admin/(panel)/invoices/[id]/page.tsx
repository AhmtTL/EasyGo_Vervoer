import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { InvoiceDetail } from "@/components/admin/payments";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getDocument } from "@/server/finance";

export const generateMetadata = titled("admin.invoices");

export default async function InvoicePage({ params }: PageProps<"/admin/invoices/[id]">) {
  await requireStaff();
  const [t, document] = await Promise.all([getTranslations(), load((await params).id, (id) => getDocument(getDb(), id))]);
  return (
    <>
      <PageHeader title={`${t(`finance.invoices.types.${document.type}`)} ${document.number}`} back={{ href: "/admin/invoices", label: t("admin.invoices") }} />
      <InvoiceDetail document={document} />
    </>
  );
}
