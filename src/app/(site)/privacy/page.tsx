import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { LegalPage } from "@/components/site/legal";

export const generateMetadata = titled("site.privacy.title");
const parts = ["what", "why", "not", "share", "keep", "rights", "contact"] as const;

export default async function PrivacyPage() {
  const t = await getTranslations("site.privacy");
  return <LegalPage title={t("title")} intro={t("intro")} parts={parts.map((id) => ({ id, title: t(`${id}.title`), text: t(`${id}.text`) }))} />;
}
