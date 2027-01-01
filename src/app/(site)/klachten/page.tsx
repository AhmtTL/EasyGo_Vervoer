import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { ContactForm } from "@/components/site/contact-form";
import { NumberedSteps, PageIntro, Section } from "@/components/site/sections";
import { Card } from "@/components/ui/surface";

export const generateMetadata = titled("complaint.title");

export default async function ComplaintPage() {
  const t = await getTranslations("complaint");
  return (
    <>
      <PageIntro title={t("title")} text={t("intro")} />
      <Section>
        <h2 className="sr-only">{t("title")}</h2>
        <NumberedSteps items={(["s1", "s2", "s3", "s4"] as const).map((key) => ({ title: t(`steps.${key}.title`), text: t(`steps.${key}.text`) }))} />
      </Section>
      <Section title={t("form")} tone="surface">
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ContactForm kind="COMPLAINT" />
          <div className="grid gap-4">
            {(["dispute", "refund"] as const).map((key) => (
              <Card key={key}>
                <h3 className="text-section">{t(key)}</h3>
                <p className="mt-2 text-muted">{t(`${key}Text`)}</p>
              </Card>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
