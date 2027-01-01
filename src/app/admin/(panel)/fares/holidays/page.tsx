import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { redirect } from "next/navigation";
import { HolidayList } from "@/components/admin/holidays";
import { Alert } from "@/components/ui/feedback";
import { today } from "@/domain/local-time";
import { editableTariff } from "@/server/pricing";

export const generateMetadata = titled("holidays.title");

export default async function HolidaysPage() {
  await requireStaff();
  const t = await getTranslations();
  const version = await editableTariff(getDb());
  if (!version) redirect("/admin/fares");
  const year = Number(today().slice(0, 4));
  return (
    <>
      <PageHeader title={t("holidays.title")} subtitle={t("holidays.subtitle")} back={version.draft ? { href: "/admin/fares/draft", label: t("versions.backToDraft") } : { href: "/admin/fares", label: t("admin.fares") }} />
      <div className="grid max-w-3xl gap-5">
        {!version.holidayEnabled && (
          <Alert tone="info" title={t("holidays.off")}>
            {t("holidays.offText")}
          </Alert>
        )}
        <HolidayList version={version} days={version.holidays} years={[year, year + 1]} />
      </div>
    </>
  );
}
