import { useTranslations } from "next-intl";
import { Spinner } from "@/components/ui/spinner";

export default function Loading() {
  const t = useTranslations("states");
  return (
    <main id="inhoud" className="flex min-h-dvh items-center justify-center">
      <p role="status" className="flex items-center gap-3 text-muted">
        <Spinner />
        {t("loadingPage")}
      </p>
    </main>
  );
}
