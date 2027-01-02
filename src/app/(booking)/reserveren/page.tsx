import { getLocale, getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { Progress } from "@/components/booking/progress";
import { TripForm } from "@/components/booking/trip-form";
import type { Locale } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { airportId, visiblePlaces } from "@/server/locations";
import { tripLimits } from "@/server/trips";

export const generateMetadata = titled("trip.title");

/** QR kartının açtığı adres. Dil çerezden gelir; adres her dilde aynıdır. */
export default async function BookingPage({ searchParams }: PageProps<"/reserveren">) {
  const db = getDb();
  const locale = (await getLocale()).toUpperCase() as Locale;
  const [t, { naar }, limits, popular, airport] = await Promise.all([getTranslations("trip"), searchParams, tripLimits(db), visiblePlaces(db, locale), airportId(db)]);
  return (
    <>
      <Progress step={1} />
      <h1 className="text-display-mobile md:text-heading">{t("title")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("intro")}</p>
      <TripForm limits={limits} popular={popular} airportId={airport} toAirport={naar === "schiphol"} />
    </>
  );
}
