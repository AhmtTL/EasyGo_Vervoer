import { titled } from "@/components/admin/server";
import { BookingView } from "@/components/booking/booking-view";
import { popularPlaces } from "@/components/booking/places";

export const generateMetadata = titled("booking.pageTitle");

export default async function ReceivedPage() {
  return <BookingView popular={await popularPlaces()} received />;
}
