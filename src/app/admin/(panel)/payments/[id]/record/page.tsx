import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { RecordPayment } from "@/components/admin/payments";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { bookingFinance } from "@/server/finance";

export const generateMetadata = titled("finance.record");

export default async function RecordPage({ params }: PageProps<"/admin/payments/[id]/record">) {
  await requireStaff();
  const [t, finance] = await Promise.all([getTranslations(), load((await params).id, (id) => bookingFinance(getDb(), id))]);
  return (
    <>
      <PageHeader title={t("finance.record")} subtitle={finance.ref} back={{ href: `/admin/payments/${finance.id}`, label: t("finance.detail", { ref: finance.ref }) }} />
      <RecordPayment finance={finance} />
    </>
  );
}
