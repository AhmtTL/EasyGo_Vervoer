"use client";

import { CalendarDays, CarFront, EuroIcon, FileText, Globe, IdCard, Inbox, LayoutDashboard, LogOut, MoreHorizontal, Settings, Tags, UserRound, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AccountMenu, BottomNav, HomeLogo, Sidebar } from "@/components/patterns/navigation";
import { useToast } from "@/components/ui/toast";
import { go } from "./go";
import { useSubmit } from "./use-submit";

/** Menüde yalnız çalışan ekranlar görünür; diğer bölümler kendi sprintleriyle eklenir. */
export function AdminShell({ name, email, children }: { name: string; email: string; children: ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const toast = useToast();
  const { submit } = useSubmit();
  const items = [
    { href: "/admin", label: t("admin.overview"), icon: LayoutDashboard },
    { href: "/admin/requests", label: t("admin.requests"), icon: Inbox },
    { href: "/admin/calendar", label: t("admin.calendar"), icon: CalendarDays },
    { href: "/admin/customers", label: t("admin.customers"), icon: Users },
    { href: "/admin/vehicles", label: t("admin.vehicles"), icon: CarFront },
    { href: "/admin/drivers", label: t("admin.drivers"), icon: IdCard },
    { href: "/admin/payments", label: t("admin.payments"), icon: EuroIcon },
    { href: "/admin/invoices", label: t("admin.invoices"), icon: FileText },
    { href: "/admin/fares", label: t("admin.fares"), icon: Tags },
    { href: "/admin/settings", label: t("admin.settings"), icon: Settings },
    { href: "/", label: t("nav.website"), icon: Globe },
  ];
  const current = items.find((item) => path === item.href || (item.href.length > 6 && path.startsWith(`${item.href}/`)))?.href ?? "";
  // Alt çubukta yer dar; kalan bölümler "Meer" sayfasındadır.
  const mobile = [...items.slice(0, 3), { href: "/admin/more", label: t("admin.more"), icon: MoreHorizontal }];
  const mobileCurrent = mobile.some((item) => item.href === current) ? current : "/admin/more";
  const signOut = async () => {
    if (await submit({ method: "POST", path: "/auth/sign-out" })) go({ next: "login" });
    else toast({ kind: "error", message: t("errors.UNEXPECTED") });
  };
  const account = (compact: boolean) => (
    <AccountMenu
      name={name}
      email={email}
      items={[
        { href: "/", label: t("nav.website"), icon: Globe },
        { href: "/admin/settings/security", label: t("settings.security"), icon: Settings },
        { label: t("nav.signOut"), icon: LogOut, onSelect: signOut },
      ]}
      trigger={
        <button type="button" aria-label={`${t("nav.account")}: ${name}`} className="flex min-h-12 w-full min-w-12 items-center justify-center gap-3 rounded-field px-3.5 text-on-navy-muted outline-accent hover:bg-navy-active">
          <UserRound aria-hidden className="size-5 shrink-0" />
          {!compact && <span className="min-w-0 flex-1 truncate text-left">{name}</span>}
        </button>
      }
    />
  );
  return (
    <div className="min-h-dvh md:flex">
      <header className="flex items-center justify-between bg-navy px-4 py-2 md:hidden">
        <HomeLogo size={72} priority />
        <div>{account(true)}</div>
      </header>
      {[true, false].map((compact) => (
        <div key={String(compact)} className={`sticky top-0 h-dvh shrink-0 flex-col justify-between overflow-y-auto bg-navy ${compact ? "hidden w-24 md:flex xl:hidden" : "hidden w-60 xl:flex"}`}>
          <Sidebar label={t("admin.navigation")} items={items} current={current} compact={compact} />
          <div className="p-3">{account(compact)}</div>
        </div>
      ))}
      <main id="inhoud" className="page-gutter min-w-0 flex-1 pt-6 pb-28 md:pb-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        <BottomNav label={t("admin.navigation")} items={mobile} current={mobileCurrent} />
      </div>
    </div>
  );
}
