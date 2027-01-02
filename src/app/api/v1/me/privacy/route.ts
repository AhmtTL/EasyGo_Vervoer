import { memberWrite } from "@/server/api";
import { requestExport } from "@/server/member";

export const POST = memberWrite("me.export", null, ({ tx, member }) => requestExport(tx, member), 201);
