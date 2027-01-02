import { notFound } from "next/navigation";
import { titled } from "@/components/admin/server";
import { TestPayment } from "@/components/booking/payment";
import { fakeCheckout } from "@/integrations/checkout";

export const generateMetadata = titled("pay.test.title");

/** Gerçek sağlayıcı açıkken bu sayfa yoktur. */
export default async function TestPaymentPage({ params }: PageProps<"/betalen/test/[id]">) {
  const payment = await fakeCheckout()?.details((await params).id);
  if (!payment || payment.status !== "OPEN") notFound();
  return <TestPayment id={payment.id} amountCents={payment.amountCents} description={payment.description} />;
}
