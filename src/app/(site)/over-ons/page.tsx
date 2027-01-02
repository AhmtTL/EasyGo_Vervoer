import { titled } from "@/components/admin/server";
import { siteFacts } from "@/components/site/facts";
import { SceneArt } from "@/components/site/scenes";
import { CallToAction, CheckList, InfoCards, PageIntro, Section } from "@/components/site/sections";
import { Card, DetailRow } from "@/components/ui/surface";

export const generateMetadata = titled("site.about.title");

export default async function AboutPage() {
  const { t } = await siteFacts();
  return (
    <>
      <PageIntro title={t("about.title")} text={t("about.intro")}>
        <SceneArt scene="canal" className="aspect-2/1 rounded-panel md:aspect-5/2" />
      </PageIntro>
      <Section title={t("about.how")}>
        <InfoCards items={(["w1", "w2", "w3"] as const).map((key) => ({ title: t(`about.${key}.title`), text: t(`about.${key}.text`) }))} />
      </Section>
      <Section tone="surface">
        <div className="grid gap-10 xl:grid-cols-2">
          <div>
            <h2 className="mb-6 text-heading">{t("about.count")}</h2>
            <CheckList items={(["c1", "c2", "c3", "c4"] as const).map((key) => t(`about.${key}`))} />
          </div>
          <div>
            <h2 className="mb-6 text-heading">{t("about.company")}</h2>
            <Card>
              <dl>
                <DetailRow label={t("about.name")}>EasyGo Vervoer</DetailRow>
                {/* Doğrulanmamış şirket bilgisi yazılmaz; işletme verince doldurulur. */}
                {(["coc", "vat", "address", "permit"] as const).map((key) => (
                  <DetailRow key={key} label={t(`about.${key}`)}>
                    {t("about.soon")}
                  </DetailRow>
                ))}
              </dl>
            </Card>
          </div>
        </div>
      </Section>
      <CallToAction />
    </>
  );
}
