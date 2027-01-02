import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { RequestDetail } from "@/components/admin/request-detail";
import { load, titled } from "@/components/admin/server";
import { createFormat } from "@/i18n/format";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { bookingFinance } from "@/server/finance";
import { getRequest } from "@/server/requests";

export const generateMetadata = titled("admin.requests");

export default async function RequestPage({ params }: PageProps<"/admin/requests/[id]">) {
  await requireStaff();
  const [t, locale, request] = await Promise.all([getTranslations(), getLocale(), load((await params).id, (id) => getRequest(getDb(), currentDrive(), id))]);
  const format = createFormat(locale);
  // Karar verilmeden ödeme kaydı yoktur.
  const finance = request.decidedAt ? await bookingFinance(getDb(), request.id) : undefined;
  const confirmed = request.status === "CONFIRMED" || request.status === "COMPLETED";
  return (
    <>
      <PageHeader title={t(confirmed ? "requests.rideTitle" : "requests.title", { ref: request.ref })} subtitle={t("requests.receivedAt", { when: format.dateTimeNumeric(request.createdAt) })} back={{ href: "/admin/requests", label: t("admin.requests") }} />
      <RequestDetail request={request} payment={finance && { state: finance.state, openCents: finance.openCents, paidCents: finance.paidCents, documents: finance.documents }} />
    </>
  );
}
