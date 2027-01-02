import { json, readBody, staffRoute } from "@/server/api";
import { proposalOptions } from "@/server/decisions";
import { currentDrive } from "@/server/drive";
import { schemas } from "@/server/schemas";

/** Gönderilmeden önce uygun saatler ve müşterinin göreceği koşullar. Hiçbir şey yazmaz. */
export const POST = staffRoute("staff", async ({ request, db, params, staff }) => json(await proposalOptions(db, currentDrive(), { id: staff.id, owner: staff.role === "OWNER" }, params.id!, await readBody(request, schemas.proposalOptions))));
