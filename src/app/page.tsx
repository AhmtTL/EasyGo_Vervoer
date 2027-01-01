import { getTranslations } from "next-intl/server";
import { LanguageMenu, ThemeSwitcher } from "@/components/patterns/preferences";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

// Geçici başlangıç sayfası. Genel site S04 ile gelir.
export default async function Home() {
  const t = await getTranslations("common");
  return (
    <main id="inhoud" className="page-gutter mx-auto grid min-h-dvh max-w-xl content-center gap-6 py-10">
      <Logo size={120} priority />
      <div>
        <h1 className="text-heading">{t("appName")}</h1>
        <p className="mt-2 text-muted">{t("localOnly")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <LanguageMenu />
        <ThemeSwitcher />
      </div>
      {process.env.APP_ENV !== "production" && <ButtonLink href="/design-system">{t("components")}</ButtonLink>}
    </main>
  );
}
