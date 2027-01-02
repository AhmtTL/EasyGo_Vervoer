import { titled } from "@/components/admin/server";
import { PaymentPage } from "@/components/booking/payment";

export const generateMetadata = titled("pay.pageTitle");

export default function PayPage() {
  return <PaymentPage />;
}
