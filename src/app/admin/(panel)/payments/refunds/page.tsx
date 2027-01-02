import { getTranslations } from "next-intl/server";
import { RefundList } from "@/components/admin/cancellations";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { PaymentTabs } from "@/components/admin/tabs";
import { requireStaff } from "@/server/auth/staff";
import { listRefunds, listReviewable } from "@/server/cancellations";
import { getDb } from "@/server/db";
import { openDifferences } from "@/server/refunds";

export const generateMetadata = titled("refunds.title");
const SIZE = 20;

export default async function RefundsPage({ searchParams }: PageProps<"/admin/payments/refunds">) {
  await requireStaff();
  const [t, query] = await Promise.all([getTranslations(), searchParams]);
  const page = Math.max(1, Number.parseInt(typeof query.page === "string" ? query.page : "", 10) || 1);
  const [{ rows, total }, { waiting, disputes, incidents }, differences] = await Promise.all([listRefunds(getDb(), { page, size: SIZE }), listReviewable(getDb()), openDifferences(getDb())]);
  return (
    <>
      <PageHeader title={t("refunds.title")} subtitle={t("refunds.subtitle")} />
      <PaymentTabs current="refunds" />
      <RefundList rows={rows} total={total} page={page} size={SIZE} waiting={waiting.length + disputes.length + incidents.length} differences={differences} />
    </>
  );
}
