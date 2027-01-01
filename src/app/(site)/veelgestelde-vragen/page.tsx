import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { QuestionSearch } from "@/components/site/faq";
import { siteFacts } from "@/components/site/facts";
import { CallToAction, PageIntro, questions, Section } from "@/components/site/sections";

export const generateMetadata = titled("nav.faq");

export default async function FaqPage() {
  const [{ t }, all] = await Promise.all([siteFacts(), getTranslations()]);
  const groups = [
    { title: t("faq.request"), items: await questions(["final", "account", "ahead"]) },
    { title: t("faq.pricing"), items: await questions(["price", "pay", "invoice"]) },
    { title: t("faq.change"), items: await questions(["cost", "oneWay", "proposal"]) },
  ];
  return (
    <>
      <PageIntro title={all("nav.faq")} text={t("faq.pageIntro")} />
      <Section>
        <QuestionSearch groups={groups} />
      </Section>
      <CallToAction title={t("faq.more")} text={t("faq.moreText")} button={all("common.contact")} href="/contact" />
    </>
  );
}
