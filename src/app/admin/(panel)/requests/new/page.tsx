import { getLocale, getTranslations } from "next-intl/server";
import { ManualBooking } from "@/components/admin/manual-booking";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { today } from "@/domain/local-time";
import type { Locale } from "@/generated/prisma/client";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { visiblePlaces } from "@/server/locations";
import { tripLimits } from "@/server/trips";

export const generateMetadata = titled("requests.add");

export default async function NewRidePage() {
  await requireStaff();
  const db = getDb();
  const [t, limits, popular] = await Promise.all([getTranslations(), tripLimits(db), getLocale().then((locale) => visiblePlaces(db, locale.toUpperCase() as Locale))]);
  return (
    <>
      <PageHeader title={t("requests.add")} subtitle={t("manual.subtitle")} back={{ href: "/admin/requests", label: t("admin.requests") }} />
      {/* Yönetici yakın saat de girebilir; hazırlık süresi yalnız müşteriyi sınırlar. */}
      <ManualBooking limits={{ ...limits, minimumNoticeMinutes: 0, showAvailability: false }} popular={popular} today={today()} />
    </>
  );
}
