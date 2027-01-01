import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { CONSENT_COOKIE, parseConsent } from "@/components/site/consent";
import { CookieSettings } from "@/components/site/cookies";
import { PageIntro, Section } from "@/components/site/sections";

export const generateMetadata = titled("cookies.pageTitle");

export default async function CookiesPage() {
  const [t, store] = await Promise.all([getTranslations("cookies"), cookies()]);
  return (
    <>
      <PageIntro title={t("pageTitle")} text={t("pageIntro")} />
      <Section>
        <CookieSettings initial={parseConsent(store.get(CONSENT_COOKIE)?.value)} />
      </Section>
    </>
  );
}
