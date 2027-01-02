import { getLocale, getTranslations } from "next-intl/server";
import { CancellationReview } from "@/components/admin/cancellations";
import { PageHeader } from "@/components/admin/page-header";
import { load, titled } from "@/components/admin/server";
import { createFormat } from "@/i18n/format";
import { requireStaff } from "@/server/auth/staff";
import { getCancellation } from "@/server/cancellations";
import { getDb } from "@/server/db";

export const generateMetadata = titled("review.title");

export default async function CancellationPage({ params }: PageProps<"/admin/payments/cancellations/[id]">) {
  await requireStaff();
  const [t, locale, item] = await Promise.all([getTranslations(), getLocale(), load((await params).id, (id) => getCancellation(getDb(), id))]);
  const format = createFormat(locale);
  return (
    <>
      <PageHeader title={t("review.one", { ref: item.ref })} subtitle={t("review.when", { received: format.dateTime(item.receivedAt), pickup: format.dateTime(item.pickupAt) })} back={{ href: "/admin/payments/cancellations", label: t("review.title") }} />
      <CancellationReview key={item.revision} item={item} />
    </>
  );
}
