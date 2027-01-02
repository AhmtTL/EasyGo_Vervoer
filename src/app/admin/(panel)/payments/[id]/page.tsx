import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentDetail } from "@/components/admin/payments";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { bookingFinance } from "@/server/finance";

export const generateMetadata = titled("admin.payments");

export default async function PaymentPage({ params }: PageProps<"/admin/payments/[id]">) {
  await requireStaff();
  const [t, finance] = await Promise.all([getTranslations(), load((await params).id, (id) => bookingFinance(getDb(), id))]);
  return (
    <>
      <PageHeader title={t("finance.detail", { ref: finance.ref })} subtitle={finance.customer.name} back={{ href: "/admin/payments", label: t("admin.payments") }} />
      <PaymentDetail finance={finance} />
    </>
  );
}
