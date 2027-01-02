import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button";

/** Panelde bulunmayan sayfa veya kayıt; menü yerinde kalır. */
export default function PanelNotFound() {
  const t = useTranslations("states.notFound");
  return (
    <div className="grid max-w-xl gap-4">
      <h1 className="text-heading">{t("title")}</h1>
      <p className="text-muted">{t("text")}</p>
      <div>
        <ButtonLink href="/admin">{t("panel")}</ButtonLink>
      </div>
    </div>
  );
}
