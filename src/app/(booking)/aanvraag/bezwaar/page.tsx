import { titled } from "@/components/admin/server";
import { DisputePage } from "@/components/booking/cancel";

export const generateMetadata = titled("cancel.dispute.action");

export default function DisputeRoutePage() {
  return <DisputePage />;
}
