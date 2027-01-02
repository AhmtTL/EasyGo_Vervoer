import { titled } from "@/components/admin/server";
import { PaymentReturn } from "@/components/booking/payment";

export const generateMetadata = titled("pay.pageTitle");

export default async function ReturnPage({ searchParams }: PageProps<"/betalen/terug">) {
  const { poging } = await searchParams;
  return <PaymentReturn attemptId={typeof poging === "string" ? poging.slice(0, 64) : "-"} />;
}
