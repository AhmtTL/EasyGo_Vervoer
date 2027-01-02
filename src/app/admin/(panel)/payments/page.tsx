import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { PaymentList } from "@/components/admin/payments";
import { titled } from "@/components/admin/server";
import { PaymentTabs } from "@/components/admin/tabs";
import { Alert } from "@/components/ui/feedback";
import { requireStaff } from "@/server/auth/staff";
import { listReviewable } from "@/server/cancellations";
import { getDb } from "@/server/db";
import { listPayments, listReviews, PAGE_SIZE } from "@/server/finance";

export const generateMetadata = titled("admin.payments");
const states = ["open", "review", "paid"] as const;

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await requireStaff();
  const [t, query] = await Promise.all([getTranslations(), searchParams]);
  const text = (name: string) => (typeof query[name] === "string" ? query[name].slice(0, 100) : "");
  const page = Math.max(1, Number.parseInt(text("page"), 10) || 1);
  const [list, reviews, review] = await Promise.all([listPayments(getDb(), { search: text("q"), state: states.find((state) => state === text("state")) ?? null, month: null, page }), listReviews(getDb()), listReviewable(getDb())]);
  const toReview = review.waiting.length + review.disputes.length + review.incidents.length;
  return (
    <>
      <PageHeader title={t("admin.payments")} subtitle={t("finance.subtitle")} />
      <PaymentTabs current="payments" />
      {toReview > 0 && (
        <div className="mb-5">
          <Alert tone="warning" title={t("refunds.toReview", { count: toReview })}>
            <Link href="/admin/payments/cancellations" className="inline-flex min-h-11 items-center font-semibold text-primary underline">
              {t("review.title")}
            </Link>
          </Alert>
        </div>
      )}
      {reviews.length > 0 && (
        <div className="mb-5">
          <Alert tone="warning" title={t("finance.toReview", { count: reviews.length })}>
            <ul>
              {reviews.map((review) => (
                <li key={review.id}>
                  <Link href={`/admin/payments/reviews/${review.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                    {review.booking ? `${review.booking.ref}: ` : ""}
                    {t(`finance.review.${review.kind}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      <PaymentList rows={list.rows} total={list.total} page={page} size={PAGE_SIZE} counts={list.counts} />
    </>
  );
}
