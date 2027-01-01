import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/feedback";
import { PageIntro, Section } from "./sections";

/** Hukuki metin onaylanana kadar sayfa taslak olduğunu açıkça söyler. */
export function LegalPage({ title, intro, parts }: { title: string; intro: string; parts: { id: string; title: string; text: ReactNode }[] }) {
  const t = useTranslations("site.legal");
  return (
    <>
      <PageIntro title={title} text={intro} />
      <Section>
        <div className="grid items-start gap-8 xl:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label={t("onPage")}>
            <p className="font-semibold">{t("onPage")}</p>
            <ul className="mt-1">
              {parts.map((part) => (
                <li key={part.id}>
                  <a href={`#${part.id}`} className="inline-flex min-h-11 items-center rounded-[4px] text-primary hover:underline">
                    {part.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="grid max-w-3xl gap-8">
            <Alert tone="warning" title={t("draft")}>
              {t("draftText")}
            </Alert>
            {parts.map((part) => (
              <section key={part.id} id={part.id} className="scroll-mt-6">
                <h2 className="text-section">{part.title}</h2>
                <p className="mt-2">{part.text}</p>
              </section>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
