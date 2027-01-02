import { Layers, MapPinPlus, Repeat } from "lucide-react";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { HomeTripForm } from "@/components/booking/trip-form";
import { Questions } from "@/components/site/faq";
import { siteFacts } from "@/components/site/facts";
import { SceneArt } from "@/components/site/scenes";
import { AirportExample, AreaChips, CallToAction, CheckList, HowItWorks, InfoCards, NoSurprises, PriceSection, questions, Section } from "@/components/site/sections";
import { ButtonLink } from "@/components/ui/button";
import type { Locale } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { airportId, visiblePlaces } from "@/server/locations";
import { tripLimits } from "@/server/trips";

export default async function HomePage() {
  const db = getDb();
  const locale = (await getLocale()).toUpperCase() as Locale;
  const [{ t, free, policy }, limits, popular, airport, faq] = await Promise.all([siteFacts(), tripLimits(db), visiblePlaces(db, locale), airportId(db), questions(["final", "pay", "cost", "ahead"])]);
  const link = "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";
  return (
    <>
      <div className="page-gutter mx-auto grid max-w-[90rem] items-start gap-8 py-8 md:py-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)] xl:grid-rows-[auto_1fr] xl:gap-x-16">
        <div>
          <h1 className="text-display-mobile md:text-display">{t("home.title")}</h1>
          <p className="mt-4 max-w-xl text-section font-normal! text-muted">{t("home.intro")}</p>
        </div>
        <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <HomeTripForm limits={limits} popular={popular} airportId={airport} />
        </div>
        <div className="flex flex-col gap-6 xl:col-start-1 xl:row-start-2 xl:flex-col-reverse xl:gap-10">
          <SceneArt scene="polder" className="aspect-2/1 rounded-panel" />
          <CheckList items={[t("home.check1"), t("home.check2"), policy.enabled ? t("home.check3", { free }) : t("cancelAlways")]} />
        </div>
      </div>
      <PriceSection linked />
      <HowItWorks />
      <Section tone="navy" title={t("airport.title")}>
        <div className="grid items-center gap-8 xl:grid-cols-2">
          <div>
            <p className="text-on-navy-muted">{t("airport.text")}</p>
            <ButtonLink href="/reserveren?naar=schiphol" variant="accent" className="mt-6 outline-accent">
              {t("airport.plan")}
            </ButtonLink>
          </div>
          <SceneArt scene="airport" className="aspect-video rounded-panel xl:row-span-2" />
          <AirportExample />
        </div>
      </Section>
      <Section title={t("options.title")}>
        <InfoCards
          items={[
            { icon: Repeat, title: t("options.return.title"), text: t("options.return.text") },
            { icon: MapPinPlus, title: t("options.stops.title"), text: t("options.stops.text") },
            { icon: Layers, title: t("options.multiple.title"), text: t("options.multiple.text") },
          ]}
        />
        <h3 className="mt-10 mb-4 text-section">{t("area.title")}</h3>
        <AreaChips />
        <p className="mt-4 text-muted">{t("area.other")}</p>
        <Link href="/werkgebied" className={link}>
          {t("area.view")}
        </Link>
      </Section>
      <NoSurprises />
      <Section title={t("faq.title")} tone="surface">
        <div className="max-w-3xl">
          <Questions items={faq} />
          <Link href="/veelgestelde-vragen" className={`mt-4 ${link}`}>
            {t("faq.all")}
          </Link>
        </div>
      </Section>
      <CallToAction title={t("cta.title")} text={t("cta.text")} />
    </>
  );
}
