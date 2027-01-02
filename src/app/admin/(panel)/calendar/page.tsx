import { CalendarPage } from "@/components/admin/calendar-page";
import { titled } from "@/components/admin/server";
import type { CalendarView } from "@/components/patterns/calendar";
import { addDays, addMonths, startOfMonth, startOfWeek, today } from "@/domain/local-time";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { calendar } from "@/server/requests";

export const generateMetadata = titled("admin.calendar");

export default async function Page({ searchParams }: PageProps<"/admin/calendar">) {
  await requireStaff();
  const query = await searchParams;
  const view: CalendarView = query.view === "day" || query.view === "month" || query.view === "agenda" ? query.view : "week";
  const asked = String(query.date ?? "");
  const date = /^20\d{2}-\d{2}-\d{2}$/.test(asked) && new Date(`${asked}T00:00:00Z`).toJSON()?.startsWith(asked) ? asked : today();
  const from = view === "day" ? date : view === "month" ? startOfMonth(date) : startOfWeek(date);
  const to = view === "day" ? addDays(date, 1) : view === "month" ? addMonths(from, 1) : addDays(from, 7);
  return <CalendarPage data={await calendar(getDb(), currentDrive(), from, to)} view={view} date={date} now={new Date().toISOString()} />;
}
