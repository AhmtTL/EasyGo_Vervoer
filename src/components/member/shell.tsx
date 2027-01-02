"use client";

import { Bell, CalendarDays, CarFront, ChevronDown, FileText, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { go } from "@/components/admin/go";
import { useSubmit } from "@/components/admin/use-submit";
import { AccountMenu, BottomNav, HomeLogo } from "@/components/patterns/navigation";
import { ConnectionNotice, UpdateNotice } from "@/components/pwa/pwa";
import { useToast } from "@/components/ui/toast";

export function useSignOut() {
  const t = useTranslations("errors");
  const toast = useToast();
  const { submit } = useSubmit();
  return async () => {
    if (await submit({ method: "POST", path: "/auth/sign-out" })) go({ next: "member-login" });
    else toast({ kind: "error", message: t("UNEXPECTED") });
  };
}

export function MemberShell({ name, email, unread, children }: { name: string; email: string; unread: number; children: ReactNode }) {
  const t = useTranslations();
  const path = usePathname();
  const signOut = useSignOut();
  const items = [
    { href: "/mijn", label: t("member.tabs.rides"), short: t("member.nav.rides"), icon: CarFront },
    { href: "/mijn/agenda", label: t("member.tabs.agenda"), short: t("member.nav.agenda"), icon: CalendarDays },
    { href: "/mijn/documenten", label: t("member.tabs.documents"), short: t("member.tabs.documents"), icon: FileText },
    { href: "/mijn/profiel", label: t("member.tabs.profile"), short: t("member.tabs.profile"), icon: UserRound },
  ];
  const current = items.findLast((item) => path === item.href || path.startsWith(`${item.href}/`)) ?? items[0]!;
  // Bölüm adı zaten başlıksa üst çubukta yinelenmez.
  const titled = !["/mijn/ritten", "/mijn/agenda", "/mijn/documenten", "/mijn/profiel"].includes(path);
  const bell = (
    <Link href="/mijn/meldingen" aria-label={t("inbox.open", { count: unread })} className="relative flex size-12 items-center justify-center rounded-field outline-accent hover:bg-navy-active">
      <Bell aria-hidden className="size-5" />
      {unread > 0 && <span aria-hidden className="numeric absolute top-1 right-0.5 min-w-5 rounded-pill bg-accent px-1 text-center text-[0.75rem] leading-5 font-semibold text-on-accent">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
  return (
    <div className="min-h-dvh">
      <header className="bg-navy text-on-navy">
        <div className="page-gutter mx-auto flex max-w-[90rem] items-center gap-3 py-2">
          <HomeLogo size={72} priority className="shrink-0" />
          {titled && <p className="text-section md:hidden">{current.label}</p>}
          <nav aria-label={t("member.navigation")} className="ml-3 hidden flex-1 md:block">
            <ul className="flex flex-wrap gap-1">
              {items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} aria-current={item === current ? "page" : undefined} className="flex min-h-12 items-center rounded-field px-3.5 text-on-navy-muted outline-accent hover:bg-navy-active aria-[current=page]:bg-navy-active aria-[current=page]:font-semibold aria-[current=page]:text-on-navy">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {bell}
            <div className="hidden md:block">
              <AccountMenu
                name={name}
                email={email}
                items={[
                  { href: "/mijn", label: t("nav.myRides"), icon: CarFront },
                  { href: "/mijn/profiel", label: t("nav.myDetails"), icon: UserRound },
                  { href: "/mijn/meldingen", label: t("inbox.title"), icon: Bell },
                  { label: t("nav.signOut"), icon: LogOut, onSelect: signOut },
                ]}
                trigger={
                  <button type="button" aria-label={`${t("nav.account")}: ${name}`} className="flex min-h-12 min-w-12 items-center gap-2 rounded-field px-3 font-semibold outline-accent hover:bg-navy-active">
                    <UserRound aria-hidden className="size-5 shrink-0" />
                    <span className="max-w-48 truncate max-lg:hidden">{name}</span>
                    <ChevronDown aria-hidden className="size-4 shrink-0" />
                  </button>
                }
              />
            </div>
          </div>
        </div>
      </header>
      <main id="inhoud" className="page-gutter pt-6 pb-28 md:pt-9 md:pb-12">
        <div className="mx-auto max-w-5xl">
          <UpdateNotice />
          <ConnectionNotice />
          {children}
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        <BottomNav label={t("member.navigation")} items={items.map(({ href, short, icon }) => ({ href, label: short, icon }))} current={current.href} />
      </div>
    </div>
  );
}

/** Seçim adreste durur; geri tuşu önceki sekmeyi açar. */
export function PillTabs({ label, items, current }: { label: string; items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="mb-5">
      <ul className="flex flex-wrap gap-1">
        {items.map((item) => (
          <li key={item.href} className="max-md:flex-1">
            <Link href={item.href} aria-current={item.href === current ? "page" : undefined} className="flex min-h-11 items-center justify-center rounded-field border border-transparent px-2.5 text-label font-semibold text-muted hover:bg-subtle aria-[current=page]:border-outline aria-[current=page]:bg-surface aria-[current=page]:text-ink md:px-3.5">
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
