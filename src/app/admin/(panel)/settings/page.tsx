import { Ban, CalendarClock, EuroIcon, History, Languages, MapPinned, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/admin/page-header";
import { titled } from "@/components/admin/server";
import { requireStaff } from "@/server/auth/staff";

export const generateMetadata = titled("settings.title");

export default async function SettingsPage() {
  await requireStaff();
  const t = await getTranslations();
  const cards = [
    { href: "/admin/fares", icon: EuroIcon, title: t("settings.fares"), text: t("settings.faresText") },
    { href: "/admin/settings/availability", icon: CalendarClock, title: t("availability.title"), text: t("settings.availabilityText") },
    { href: "/admin/settings/cancellation", icon: Ban, title: t("settings.cancellation"), text: t("settings.cancellationText") },
    { href: "/admin/settings/areas", icon: MapPinned, title: t("settings.region"), text: t("settings.regionText") },
    { href: "/admin/settings/users", icon: UsersRound, title: t("users.title"), text: t("settings.usersText") },
    { href: "/admin/settings/security", icon: ShieldCheck, title: t("settings.security"), text: t("settings.securityText") },
    { href: "/admin/settings/log", icon: History, title: t("settings.log"), text: t("settings.logText") },
    { href: "/admin/settings/preferences", icon: Languages, title: t("settings.preferences"), text: t("settings.preferencesText") },
  ];
  return (
    <>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="flex h-full gap-3 rounded-card border border-hairline bg-surface p-5 hover:bg-subtle active:bg-pressed">
              <Icon aria-hidden className="size-6 shrink-0 text-primary" />
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-muted">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
