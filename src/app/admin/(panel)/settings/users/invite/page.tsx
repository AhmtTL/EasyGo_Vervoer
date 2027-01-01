import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { Forbidden, titled } from "@/components/admin/server";
import { InviteForm } from "@/components/admin/users";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("users.invite");

export default async function InvitePage() {
  if ((await requireStaff()).role !== "OWNER") return <Forbidden />;
  const t = await getTranslations("users");
  return (
    <>
      <PageHeader title={t("invite")} subtitle={t("inviteText")} back={{ href: "/admin/settings/users", label: t("title") }} />
      <InviteForm />
    </>
  );
}
