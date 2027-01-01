import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CONSENT_COOKIE, parseConsent } from "@/components/site/consent";
import { CookieBanner } from "@/components/site/cookies";
import { Footer, Header } from "@/components/site/frame";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const consent = parseConsent((await cookies()).get(CONSENT_COOKIE)?.value);
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="inhoud" className="flex-1">
        {children}
      </main>
      <Footer />
      {!consent && <CookieBanner />}
    </div>
  );
}
