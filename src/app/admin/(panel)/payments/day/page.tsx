import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { DayClosing } from "@/components/admin/payments";
import { titled } from "@/components/admin/server";
import { PaymentTabs } from "@/components/admin/tabs";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { dayOverview, isDate, localToday } from "@/server/finance";

export const generateMetadata = titled("finance.day.title");

export default async function DayPage({ searchParams }: PageProps<"/admin/payments/day">) {
  await requireStaff();
  const [t, { date }] = await Promise.all([getTranslations(), searchParams]);
  const today = localToday();
  const day = typeof date === "string" && isDate(date) && date < today ? date : today;
  const overview = await dayOverview(getDb(), day);
  return (
    <>
      <PageHeader title={t("finance.day.title")} subtitle={t("finance.day.subtitle")} />
      <PaymentTabs current="day" />
      <DayClosing key={day} day={overview} today={today} />
    </>
  );
}
