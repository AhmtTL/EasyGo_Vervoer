import { writeRoute } from "@/server/api";
import { reopenResource } from "@/server/resources";

export const DELETE = writeRoute("staff", "block.release", null, ({ tx, actor, id }) => reopenResource(tx, actor, id));
