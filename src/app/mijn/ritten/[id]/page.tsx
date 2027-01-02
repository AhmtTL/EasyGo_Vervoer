import { load, titled } from "@/components/admin/server";
import { popularPlaces } from "@/components/booking/places";
import { MemberBooking } from "@/components/member/rides";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { listMemberDocuments, memberBooking } from "@/server/member";

export const generateMetadata = titled("nav.myRides");

export default async function MemberRidePage({ params }: PageProps<"/mijn/ritten/[id]">) {
  const member = await requireMember();
  const { id } = await params;
  const [{ booking, token }, popular, documents] = await Promise.all([load(id, (key) => memberBooking(getDb(), getEnv().BETTER_AUTH_SECRET, member.id, key)), popularPlaces(), listMemberDocuments(getDb(), member.id)]);
  return <MemberBooking key={`${id}-${booking.status}`} id={id} initial={booking} token={token} popular={popular} documents={documents.filter((item) => item.bookingId === id)} />;
}
