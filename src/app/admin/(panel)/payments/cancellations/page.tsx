import { getTranslations } from "next-intl/server";
import { CancellationList } from "@/components/admin/cancellations";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { listReviewable } from "@/server/cancellations";
import { getDb } from "@/server/db";

export const generateMetadata = titled("review.title");

export default async function CancellationsPage() {
  await requireStaff();
  const [t, list] = await Promise.all([getTranslations(), listReviewable(getDb())]);
  return (
    <>
      <PageHeader title={t("review.title")} subtitle={t("review.waiting", { count: list.waiting.length })} back={{ href: "/admin/payments", label: t("admin.payments") }} />
      <CancellationList {...list} />
    </>
  );
}
