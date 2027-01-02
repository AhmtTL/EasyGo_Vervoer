import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { Inbox } from "@/components/member/inbox";
import { requireMember } from "@/server/auth/member";
import { getDb } from "@/server/db";
import { listInbox } from "@/server/member";

export const generateMetadata = titled("inbox.title");

export default async function InboxPage() {
  const member = await requireMember();
  const t = await getTranslations();
  return (
    <>
      <PageHeader back={{ href: "/mijn", label: t("nav.myRides") }} title={t("inbox.title")} />
      <Inbox items={await listInbox(getDb(), member.id)} />
    </>
  );
}
