import { CarFront, Layers, MapPinPlus, MessageSquare, Plane, Repeat } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { siteFacts } from "@/components/site/facts";
import { CallToAction, HowItWorks, InfoCards, PageIntro, Section } from "@/components/site/sections";
import { ButtonLink } from "@/components/ui/button";

export const generateMetadata = titled("nav.services");

export default async function ServicesPage() {
  const [{ t }, nav] = await Promise.all([siteFacts(), getTranslations("nav")]);
  const plan = { href: "/reserveren", link: t("services.plan") };
  return (
    <>
      <PageIntro title={nav("services")} text={t("services.intro")}>
        <ButtonLink href="/reserveren" variant="accent">
          {t("services.plan")}
        </ButtonLink>
      </PageIntro>
      <Section title={t("services.choose")}>
        <InfoCards
          items={[
            { icon: CarFront, title: t("options.single.title"), text: t("options.single.text"), ...plan },
            { icon: Repeat, title: t("options.return.title"), text: t("options.return.text"), ...plan },
            { icon: MapPinPlus, title: t("options.stops.title"), text: t("options.stops.text"), ...plan },
            { icon: Layers, title: t("options.multiple.title"), text: t("options.multiple.text"), ...plan },
            { icon: Plane, title: t("options.airport.title"), text: t("options.airport.text"), href: "/schiphol", link: t("airport.pageTitle") },
            { icon: MessageSquare, title: t("options.quote.title"), text: t("options.quote.text"), href: "/contact?onderwerp=quote", link: t("services.ask") },
          ]}
        />
      </Section>
      <HowItWorks />
      <CallToAction />
    </>
  );
}
