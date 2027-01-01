import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { FareSimulator } from "@/components/admin/fare-simulator";
import { today } from "@/domain/local-time";
import { listAreas } from "@/server/operations";
import { listTariffs, previewPrices } from "@/server/pricing";

export const generateMetadata = titled("fares.test");

export default async function FareTestPage() {
  const staff = await requireStaff();
  const db = getDb();
  const [t, { draft }, areas] = await Promise.all([getTranslations(), listTariffs(db), listAreas(db)]);
  const [base, core] = [areas.find((area) => area.isBase), areas.find((area) => area.isCore && !area.isBase)];
  const input = { metres: 20_000, minutes: 30, pickupDate: draft?.effectiveDate ?? today(), pickupTime: "12:00", originAreaId: base?.id ?? null, destinationAreaId: core?.id ?? null };
  const preview = await previewPrices(db, input);
  return (
    <>
      <PageHeader title={t("fares.test")} subtitle={t("fares.testSubtitle")} back={{ href: "/admin/fares", label: t("admin.fares") }} />
      <FareSimulator initial={{ input, preview }} areas={areas.filter((area) => area.active).map(({ id, name }) => ({ id, name }))} draft={draft ?? null} owner={staff.role === "OWNER"} />
    </>
  );
}
