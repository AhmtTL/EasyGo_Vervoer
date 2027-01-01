import { getTranslations } from "next-intl/server";
import { CustomerForm } from "@/components/admin/customers";
import { PageHeader } from "@/components/admin/page-header";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getCustomer } from "@/server/customers";
import { getDb } from "@/server/db";

export const generateMetadata = titled("customers.edit");

export default async function EditCustomerPage({ params }: PageProps<"/admin/customers/[id]/edit">) {
  await requireStaff();
  const t = await getTranslations("customers");
  const customer = await load((await params).id, (id) => getCustomer(getDb(), id));
  return (
    <>
      <PageHeader title={t("editTitle", { name: customer.name })} back={{ href: `/admin/customers/${customer.id}`, label: customer.name }} />
      <CustomerForm customer={customer} />
    </>
  );
}
