import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { DetailsForm } from "@/components/booking/details-form";
import { Progress } from "@/components/booking/progress";
import { popularPlaces } from "@/components/booking/places";
import { memberContact } from "@/server/auth/member";

export const generateMetadata = titled("booking.detailsTitle");

export default async function DetailsPage() {
  const [t, popular, member] = await Promise.all([getTranslations("booking"), popularPlaces(), memberContact()]);
  return (
    <>
      <Progress step={2} />
      <h1 className="text-display-mobile md:text-heading">{t("detailsTitle")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("detailsIntro")}</p>
      <DetailsForm popular={popular} member={member} />
    </>
  );
}
