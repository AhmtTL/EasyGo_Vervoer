import { writeRoute } from "@/server/api";
import { resendPaymentLink } from "@/server/payments";

export const POST = writeRoute("staff", "payment.link", null, ({ tx, actor, id }) => resendPaymentLink(tx, actor, id));
