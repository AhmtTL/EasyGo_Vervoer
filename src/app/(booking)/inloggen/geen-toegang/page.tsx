import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { AuthPage } from "@/components/member/auth";
import { ButtonLink } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";
import { accountKind } from "@/server/auth/member";

export const generateMetadata = titled("states.forbidden.title");

/** Yönetici müşteri paneline, müşteri başka bir alana girmeye çalışınca. */
export default async function NoAccessPage() {
  const t = await getTranslations();
  const staff = (await accountKind()) === "staff";
  return (
    <AuthPage title={t("nav.myRides")} text={t("signin.cannotOpen")}>
      <StatePanel
        state="forbidden"
        actions={
          <>
            <ButtonLink href={staff ? "/admin" : "/mijn"}>{t(staff ? "states.notFound.panel" : "member.toRides")}</ButtonLink>
            <ButtonLink href="/contact" variant="quiet">
              {t("common.contact")}
            </ButtonLink>
          </>
        }
      />
    </AuthPage>
  );
}
