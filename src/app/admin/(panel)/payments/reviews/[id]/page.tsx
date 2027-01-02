import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { ReviewPayment } from "@/components/admin/payments";
import { load, titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getReview } from "@/server/finance";

export const generateMetadata = titled("finance.reviewTitle");

export default async function ReviewPage({ params }: PageProps<"/admin/payments/reviews/[id]">) {
  await requireStaff();
  const [t, review] = await Promise.all([getTranslations(), load((await params).id, (id) => getReview(getDb(), id))]);
  return (
    <>
      <PageHeader title={t("finance.reviewTitle")} back={{ href: "/admin/payments", label: t("admin.payments") }} />
      <ReviewPayment review={review} />
    </>
  );
}
