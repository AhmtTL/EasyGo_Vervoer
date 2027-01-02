import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CONSENT_COOKIE, parseConsent } from "@/components/site/consent";
import { CookieBanner } from "@/components/site/cookies";
import { Footer, Header } from "@/components/site/frame";
import { accountKind } from "@/server/auth/member";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const consent = parseConsent((await cookies()).get(CONSENT_COOKIE)?.value);
  const account = await accountKind();
  return (
    <div className="flex min-h-dvh flex-col">
      <Header account={account} />
      <main id="inhoud" className="flex-1">
        {children}
      </main>
      <Footer account={account} />
      {!consent && <CookieBanner />}
    </div>
  );
}
