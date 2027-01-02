import { writeRoute } from "@/server/api";
import { recordSettlement } from "@/server/payments";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "ride.settle", schemas.settlement, ({ tx, actor, id, body }) => recordSettlement(tx, actor, id, body), 201);
