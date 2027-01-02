import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { AuthPage } from "@/components/member/auth";
import { ButtonLink } from "@/components/ui/button";

export const generateMetadata = titled("member.privacy.deleted");

export default async function DeletedPage() {
  const t = await getTranslations();
  return (
    <AuthPage title={t("member.privacy.deleted")} text={t("member.privacy.deletedText")}>
      <div>
        <ButtonLink href="/">{t("states.notFound.action")}</ButtonLink>
      </div>
    </AuthPage>
  );
}
