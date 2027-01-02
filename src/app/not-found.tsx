import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { titled } from "@/components/admin/server";
import { BookingFooter, Header } from "@/components/site/frame";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export const generateMetadata: () => Promise<Metadata> = titled("states.notFound.title");

/** F20 · 30. Kaydı olmayan her adreste açılır. */
export default function NotFound() {
  const t = useTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="inhoud" className="page-gutter mx-auto w-full max-w-xl flex-1 py-10 md:py-16">
        <h1 className="text-display-mobile md:text-heading">{t("states.notFound.title")}</h1>
        <p className="mt-3 mb-5">{t("states.notFound.text")}</p>
        <Alert title={t("states.notFound.kept")}>{t("states.notFound.keptText")}</Alert>
        <div className="mt-5 grid gap-3 md:flex">
          <ButtonLink href="/reserveren">{t("actions.request")}</ButtonLink>
          <ButtonLink href="/" variant="secondary">
            {t("states.notFound.action")}
          </ButtonLink>
        </div>
      </main>
      <BookingFooter />
    </div>
  );
}
