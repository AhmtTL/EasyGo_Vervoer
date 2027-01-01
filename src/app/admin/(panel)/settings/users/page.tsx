import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { SearchField } from "@/components/admin/search-field";
import { Forbidden, titled } from "@/components/admin/server";
import { Invitations, RoleRights, UserTable } from "@/components/admin/users";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/surface";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { listOpenInvitations, listStaff } from "@/server/users";

export const generateMetadata = titled("users.title");

export default async function UsersPage({ searchParams }: PageProps<"/admin/settings/users">) {
  if ((await requireStaff()).role !== "OWNER") return <Forbidden />;
  const t = await getTranslations();
  const { q } = await searchParams;
  const db = getDb();
  const [users, invitations] = await Promise.all([listStaff(db, typeof q === "string" ? q.slice(0, 100) : ""), listOpenInvitations(db)]);
  return (
    <>
      <PageHeader
        title={t("users.title")}
        subtitle={t("users.subtitle")}
        back={{ href: "/admin/settings", label: t("settings.title") }}
        action={<ButtonLink href="/admin/settings/users/invite">{t("users.invite")}</ButtonLink>}
      />
      <div className="grid gap-5">
        <p className="text-muted">{t("users.scope")}</p>
        <SearchField placeholder={t("users.search")} />
        {users.length ? <UserTable users={users} /> : <Card>{t("states.noResults.title")}</Card>}
        {invitations.length > 0 && <Invitations invitations={invitations} />}
        <RoleRights />
      </div>
    </>
  );
}
