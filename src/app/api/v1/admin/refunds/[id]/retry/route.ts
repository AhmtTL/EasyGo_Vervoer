import { writeRoute } from "@/server/api";
import { retryRefund } from "@/server/refunds";

export const POST = writeRoute("staff", "refund.retry", null, ({ tx, actor, id }) => retryRefund(tx, actor, id), 201);
