import { writeRoute } from "@/server/api";
import { closeResource } from "@/server/resources";
import { schemas } from "@/server/schemas";

export const POST = writeRoute("staff", "block.create", schemas.block, ({ tx, actor, body }) => closeResource(tx, actor, body), 201);
