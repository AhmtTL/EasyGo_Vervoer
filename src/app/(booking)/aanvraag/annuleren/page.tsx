import { titled } from "@/components/admin/server";
import { CancelPage } from "@/components/booking/cancel";
import { popularPlaces } from "@/components/booking/places";

export const generateMetadata = titled("cancel.title");

export default async function CancelRidePage() {
  return <CancelPage popular={await popularPlaces()} />;
}
