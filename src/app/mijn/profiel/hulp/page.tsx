import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { HelpPage } from "@/components/member/profile";
import { requireMember } from "@/server/auth/member";

export const generateMetadata = titled("member.helpPage");

export default async function MemberHelp() {
  await requireMember();
  const t = await getTranslations("member");
  return (
    <>
      <PageHeader back={{ href: "/mijn/profiel", label: t("tabs.profile") }} title={t("helpPage")} subtitle={t("help.text")} />
      <HelpPage />
    </>
  );
}
