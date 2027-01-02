import { titled } from "@/components/admin/server";
import { MemberAgenda } from "@/components/member/agenda";
import type { CalendarView } from "@/components/patterns/calendar";
import { today } from "@/domain/local-time";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { listMemberRides } from "@/server/member";

export const generateMetadata = titled("member.tabs.agenda");
const views = ["day", "week", "month", "agenda"];

export default async function MemberAgendaPage({ searchParams }: PageProps<"/mijn/agenda">) {
  const member = await requireMember();
  const { weergave, datum } = await searchParams;
  const valid = typeof datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datum) && !Number.isNaN(Date.parse(datum));
  return <MemberAgenda rides={await listMemberRides(getDb(), member.id)} view={views.includes(String(weergave)) ? (weergave as CalendarView) : "month"} date={valid ? datum : today()} now={new Date().toISOString()} />;
}
