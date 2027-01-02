import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CONSENT_COOKIE, parseConsent } from "@/components/site/consent";
import { CookieBanner } from "@/components/site/cookies";
import { BookingFooter, Header } from "@/components/site/frame";
import { accountKind } from "@/server/auth/member";

export default async function BookingLayout({ children }: { children: ReactNode }) {
  const consent = parseConsent((await cookies()).get(CONSENT_COOKIE)?.value);
  const account = await accountKind();
  return (
    <div className="flex min-h-dvh flex-col">
      <Header account={account} />
      <main id="inhoud" className="page-gutter mx-auto w-full max-w-[90rem] flex-1 py-6 md:py-10">
        {children}
      </main>
      <BookingFooter />
      {!consent && <CookieBanner />}
    </div>
  );
}
