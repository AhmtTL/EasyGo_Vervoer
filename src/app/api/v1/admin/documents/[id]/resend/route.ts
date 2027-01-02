import { writeRoute } from "@/server/api";
import { resendDocument } from "@/server/finance";

export const POST = writeRoute("staff", "document.resend", null, ({ tx, actor, id }) => resendDocument(tx, actor, id));
