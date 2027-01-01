"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <main id="inhoud" className="page-gutter flex min-h-dvh items-center">
      <StatePanel state="error" headingLevel="h1" actions={<Button onClick={reset}>{t("retry")}</Button>} />
    </main>
  );
}
