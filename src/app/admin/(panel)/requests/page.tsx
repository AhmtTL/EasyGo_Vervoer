import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { AllRides, OpenRequests } from "@/components/admin/requests";
import { titled } from "@/components/admin/server";
import { RequestTabs } from "@/components/admin/tabs";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import type { RideStatus } from "@/generated/prisma/client";
import { today } from "@/domain/local-time";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { currentDrive } from "@/server/drive";
import { listRides, openRequests, PAGE_SIZE } from "@/server/requests";

export const generateMetadata = titled("admin.requests");
const statuses = ["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NOT_ACCEPTED"];

export default async function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  await requireStaff();
  const db = getDb();
  const [t, query] = await Promise.all([getTranslations(), searchParams]);
  const text = (name: string) => (typeof query[name] === "string" ? query[name].slice(0, 100) : "");
  const all = text("tab") === "all";
  const add = (
    <ButtonLink href="/admin/requests/new" variant="accent">
      {t("requests.add")}
    </ButtonLink>
  );
  if (!all) {
    const rows = await openRequests(db, currentDrive());
    const blocked = rows.filter((row) => row.state === "conflict");
    return (
      <>
        <PageHeader title={t("admin.requests")} subtitle={t("requests.open", { count: rows.length })} action={add} />
        <RequestTabs current="open" />
        {blocked.length > 0 && (
          <div className="mb-5">
            <Alert tone="danger" title={t("requests.blocked", { refs: blocked.map((row) => row.ref).join(", "), count: blocked.length })}>
              {t("requests.blockedText")}
            </Alert>
          </div>
        )}
        <OpenRequests rows={rows} search={text("q")} />
      </>
    );
  }
  const page = Math.max(1, Number.parseInt(text("page"), 10) || 1);
  const [{ rows, total }, resources] = await Promise.all([
    listRides(db, {
      search: text("q"),
      month: /^\d{4}-(0[1-9]|1[0-2])$/.test(text("month")) ? text("month") : null,
      status: statuses.includes(text("status")) ? (text("status") as RideStatus) : null,
      resourceId: /^[0-9a-f-]{36}$/i.test(text("resource")) ? text("resource") : null,
      page,
    }),
    db.resource.findMany({ orderBy: { createdAt: "asc" }, include: { vehicle: { select: { name: true } }, driver: { select: { name: true } } } }),
  ]);
  return (
    <>
      <PageHeader title={t("requests.allRides")} subtitle={t("requests.found", { count: total })} action={add} />
      <RequestTabs current="all" />
      <AllRides rows={rows} total={total} page={page} size={PAGE_SIZE} today={today()} resources={resources.map(({ id, vehicle, driver }) => ({ id, name: (vehicle ?? driver)!.name }))} />
    </>
  );
}
