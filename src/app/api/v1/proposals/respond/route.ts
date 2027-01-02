import { json, publicRoute } from "@/server/api";
import { viewBooking } from "@/server/bookings";
import { respondToProposal } from "@/server/decisions";
import { limitClient } from "@/server/rate-limit";
import { schemas } from "@/server/schemas";

export const POST = publicRoute(schemas.proposalAnswer, async ({ request, db, body: { token, proposalId, decision } }) => {
  await limitClient(db, request, "proposal-answer", 20, 3600);
  await respondToProposal(db, token, proposalId, decision);
  return json(await viewBooking(db, token));
});
