import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { LegalPage } from "@/components/site/legal";

export const generateMetadata = titled("site.terms.title");
const parts = ["request", "price", "proposal", "pay", "cancel", "liability", "complaints"] as const;

export default async function TermsPage() {
  const t = await getTranslations("site.terms");
  return <LegalPage title={t("title")} intro={t("intro")} parts={parts.map((id) => ({ id, title: t(`${id}.title`), text: t(`${id}.text`) }))} />;
}
