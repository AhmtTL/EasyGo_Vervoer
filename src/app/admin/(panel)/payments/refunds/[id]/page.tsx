import { getTranslations } from "next-intl/server";
import { RefundDetail } from "@/components/admin/cancellations";
import { PageHeader } from "@/components/admin/page-header";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getRefund } from "@/server/cancellations";
import { getDb } from "@/server/db";

export const generateMetadata = titled("refunds.one");

export default async function RefundPage({ params }: PageProps<"/admin/payments/refunds/[id]">) {
  await requireStaff();
  const [t, refund] = await Promise.all([getTranslations(), load((await params).id, (id) => getRefund(getDb(), id))]);
  return (
    <>
      <PageHeader title={t("refunds.detail", { ref: refund.ref })} subtitle={refund.customer} back={{ href: "/admin/payments/refunds", label: t("refunds.title") }} />
      <RefundDetail key={refund.status} refund={refund} />
    </>
  );
}
