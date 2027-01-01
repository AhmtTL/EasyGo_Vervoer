import { getTranslations } from "next-intl/server";
import { CustomerForm } from "@/components/admin/customers";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("customers.add");

export default async function NewCustomerPage() {
  await requireStaff();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("customers.add")} back={{ href: "/admin/customers", label: t("admin.customers") }} />
      <CustomerForm />
    </>
  );
}
