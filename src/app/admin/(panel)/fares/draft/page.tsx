import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { redirect } from "next/navigation";
import { TariffForm } from "@/components/admin/fares";
import { today } from "@/domain/local-time";
import { listAreas } from "@/server/operations";
import { listTariffs } from "@/server/pricing";

export const generateMetadata = titled("versions.isDraft");

export default async function FareDraftPage() {
  await requireStaff();
  const t = await getTranslations();
  const [{ active, draft }, areas] = await Promise.all([listTariffs(getDb()), listAreas(getDb())]);
  if (!draft || !active) redirect("/admin/fares");
  return (
    <>
      <PageHeader title={t("admin.fares")} subtitle={t("fares.draftSubtitle", { number: draft.number })} back={{ href: "/admin/fares", label: t("admin.fares") }} />
      <TariffForm draft={draft} active={active} base={areas.find((area) => area.isBase)?.name ?? ""} today={today()} />
    </>
  );
}
