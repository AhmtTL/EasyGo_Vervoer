import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { LinkForm } from "@/components/booking/link-form";

export const generateMetadata = titled("booking.newLink");

export default async function LinkPage() {
  const t = await getTranslations("booking.link");
  return (
    <>
      <h1 className="text-display-mobile md:text-heading">{t("title")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("intro")}</p>
      <LinkForm />
    </>
  );
}
