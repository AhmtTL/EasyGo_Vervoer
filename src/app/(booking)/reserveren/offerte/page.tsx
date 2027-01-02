import { titled } from "@/components/admin/server";
import { QuoteRequestForm } from "@/components/booking/quote-request-form";
import { popularPlaces } from "@/components/booking/places";

export const generateMetadata = titled("quote.title");

export default async function QuoteRequestPage() {
  return <QuoteRequestForm popular={await popularPlaces()} />;
}
