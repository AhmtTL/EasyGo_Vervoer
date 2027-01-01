import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { Forbidden, load, titled } from "@/components/admin/server";
import { AccessForm } from "@/components/admin/users";
import { requireStaff } from "@/server/auth/staff";
import { getDb } from "@/server/db";
import { getStaffUser } from "@/server/users";

export const generateMetadata = titled("users.title");

export default async function UserPage({ params }: PageProps<"/admin/settings/users/[id]">) {
  if ((await requireStaff()).role !== "OWNER") return <Forbidden />;
  const t = await getTranslations("users");
  const user = await load((await params).id, (id) => getStaffUser(getDb(), id));
  return (
    <>
      <PageHeader title={user.name} subtitle={user.email} back={{ href: "/admin/settings/users", label: t("title") }} />
      <AccessForm key={user.revision} user={user} />
    </>
  );
}
