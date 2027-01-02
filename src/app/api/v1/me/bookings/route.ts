import { memberWrite } from "@/server/api";
import { memberActor } from "@/server/auth/member";
import { claimGuestBookings } from "@/server/member";

/** Hesapsız verilmiş rezervasyonları, doğrulanmış aynı adresle hesaba bağlar (EC-18). */
export const POST = memberWrite("me.claim", null, ({ tx, member, requestId }) => claimGuestBookings(tx, memberActor(member, requestId), member));
