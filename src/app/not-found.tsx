import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";

export default function NotFound() {
  const t = useTranslations("states.notFound");
  return (
    <main id="inhoud" className="page-gutter flex min-h-dvh items-center">
      <StatePanel state="notFound" headingLevel="h1" actions={<ButtonLink href="/">{t("action")}</ButtonLink>} />
    </main>
  );
}
