import { revisionOf, writeRoute } from "@/server/api";
import { saveCustomerSettings } from "@/server/availability";
import { schemas } from "@/server/schemas";

export const PUT = writeRoute("staff", "operation.customer", schemas.customerSettings, ({ tx, actor, body, request }) => saveCustomerSettings(tx, actor, revisionOf(request), body));
