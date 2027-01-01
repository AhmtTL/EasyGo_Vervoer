import { titled } from "@/components/admin/server";
import { siteFacts } from "@/components/site/facts";
import { AreaChips, CallToAction, InfoCards, PageIntro, Section } from "@/components/site/sections";

export const generateMetadata = titled("site.area.pageTitle");

export default async function AreaPage() {
  const { t } = await siteFacts();
  return (
    <>
      <PageIntro title={t("area.pageTitle")} text={t("area.pageIntro")} />
      <Section title={t("area.popular")}>
        <AreaChips />
        <p className="mt-4 text-muted">{t("area.other")}</p>
      </Section>
      <Section title={t("area.outside")} tone="surface">
        <InfoCards columns={2} items={(["outside1", "outside2"] as const).map((key) => ({ title: t(`area.${key}.title`), text: t(`area.${key}.text`) }))} />
      </Section>
      <CallToAction />
    </>
  );
}
