import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { Review } from "@/components/booking/review";
import { Progress } from "@/components/booking/progress";
import { popularPlaces } from "@/components/booking/places";

export const generateMetadata = titled("booking.reviewTitle");

export default async function ReviewPage() {
  const [t, popular] = await Promise.all([getTranslations("booking"), popularPlaces()]);
  return (
    <>
      <Progress step={3} />
      <h1 className="text-display-mobile md:text-heading">{t("reviewTitle")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("reviewIntro")}</p>
      <Review popular={popular} />
    </>
  );
}
