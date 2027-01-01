import { titled } from "@/components/admin/server";
import { Questions } from "@/components/site/faq";
import { siteFacts } from "@/components/site/facts";
import { AirportExample, CallToAction, CheckList, InfoCards, PageIntro, Section } from "@/components/site/sections";

export const generateMetadata = titled("site.airport.pageTitle");

export default async function AirportPage() {
  const { t, operation } = await siteFacts();
  return (
    <>
      <PageIntro title={t("airport.pageTitle")} text={t("airport.pageIntro")} />
      <Section>
        <div className="grid items-start gap-8 xl:grid-cols-2">
          <div>
            <h2 className="text-heading">{t("airport.to")}</h2>
            <p className="mt-3 mb-5 text-muted">{t("airport.toText")}</p>
            <CheckList items={[t("airport.check1", { margin: operation.airportMarginMinutes }), t("airport.check2"), t("airport.check3")]} />
          </div>
          <div>
            <h2 className="mb-3 text-section">{t("airport.example")}</h2>
            <AirportExample />
          </div>
        </div>
      </Section>
      <Section title={t("airport.from")} tone="surface">
        <InfoCards columns={2} items={(["from1", "from2"] as const).map((key) => ({ title: t(`airport.${key}.title`), text: t(`airport.${key}.text`) }))} />
      </Section>
      <Section title={t("airport.questions")}>
        <div className="max-w-3xl">
          <Questions items={(["q1", "q2", "q3"] as const).map((key) => ({ key, q: t(`airport.${key}.q`), a: t(`airport.${key}.a`) }))} />
        </div>
      </Section>
      <CallToAction title={t("airport.ctaTitle")} button={t("airport.plan")} href="/reserveren?naar=schiphol" />
    </>
  );
}
