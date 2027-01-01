import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { ContactForm } from "@/components/site/contact-form";
import { PageIntro, Section } from "@/components/site/sections";
import { Card } from "@/components/ui/surface";

export const generateMetadata = titled("contact.title");

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const [t, { onderwerp }] = await Promise.all([getTranslations("contact"), searchParams]);
  return (
    <>
      <PageIntro title={t("title")} text={t("intro")} />
      <Section>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ContactForm kind="QUESTION" quote={onderwerp === "quote"} />
          <div className="grid gap-4">
            <Card>
              <h2 className="text-section">{t("direct")}</h2>
              <p className="mt-2">{t("phoneSoon")}</p>
              <p>{t("emailSoon")}</p>
              <p className="mt-2 text-label text-muted">{t("unchecked")}</p>
            </Card>
            <Card>
              <h2 className="text-section">{t("ownRide")}</h2>
              <p className="mt-2 text-muted">{t("ownRideText")}</p>
            </Card>
          </div>
        </div>
      </Section>
    </>
  );
}
