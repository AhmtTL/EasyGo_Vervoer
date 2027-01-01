"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { SiteFooter, SiteHeader } from "@/components/patterns/navigation";

/** Müşteri hesapları gelene kadar giriş yönetim paneline gider ve "Mijn ritten" bağlantısı gösterilmez. */
const SIGN_IN = "/admin/login";

export function Header() {
  const t = useTranslations("nav");
  const path = usePathname();
  return (
    <SiteHeader
      current={path}
      signInHref={SIGN_IN}
      requestHref="/reserveren"
      items={[
        { href: "/", label: t("home") },
        { href: "/diensten", label: t("services") },
        { href: "/tarieven", label: t("fares") },
        { href: "/over-ons", label: t("about") },
        { href: "/contact", label: t("contact") },
      ]}
    />
  );
}

export function Footer() {
  const t = useTranslations("nav");
  return (
    <SiteFooter
      groups={[
        {
          title: "EasyGo Vervoer",
          items: [
            { href: "/diensten", label: t("services") },
            { href: "/tarieven", label: t("fares") },
            { href: "/werkgebied", label: t("workArea") },
            { href: "/schiphol", label: t("airport") },
            { href: "/over-ons", label: t("about") },
            { href: "/veelgestelde-vragen", label: t("faq") },
          ],
        },
        {
          title: t("help"),
          items: [
            { href: "/contact", label: t("contact") },
            { href: "/klachten", label: t("complaints") },
            { href: SIGN_IN, label: t("signIn") },
          ],
        },
        {
          title: t("conditions"),
          items: [
            { href: "/annuleren", label: t("cancelRefund") },
            { href: "/voorwaarden", label: t("terms") },
            { href: "/privacy", label: t("privacy") },
            { href: "/cookies", label: t("cookies") },
          ],
        },
      ]}
    />
  );
}

/** Rezervasyon akışında dikkat dağıtmayan kısa alt bölüm. */
export function BookingFooter() {
  const t = useTranslations("nav");
  return (
    <footer className="border-t border-hairline bg-surface">
      <nav aria-label={t("conditions")} className="page-gutter mx-auto flex max-w-[90rem] flex-col gap-x-6 py-6 md:flex-row md:flex-wrap">
        {(
          [
            ["/contact", "contact"],
            ["/annuleren", "cancelRefund"],
            ["/voorwaarden", "terms"],
            ["/privacy", "privacy"],
          ] as const
        ).map(([href, label]) => (
          <Link key={href} href={href} className="inline-flex min-h-11 items-center rounded-[4px] text-primary hover:underline">
            {t(label)}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
