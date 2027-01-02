import { getTranslations } from "next-intl/server";
import { titled } from "@/components/admin/server";
import { AuthPage } from "@/components/member/auth";
import { ButtonLink } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";

export const generateMetadata = titled("states.signedOut.title");

export default async function SignedOutPage() {
  const t = await getTranslations();
  return (
    <AuthPage title={t("nav.myRides")} text={t("signin.again")}>
      <StatePanel
        state="signedOut"
        actions={
          <>
            <ButtonLink href="/inloggen">{t("signin.title")}</ButtonLink>
            <ButtonLink href="/reserveren" variant="quiet">
              {t("signin.without")}
            </ButtonLink>
          </>
        }
      />
    </AuthPage>
  );
}
