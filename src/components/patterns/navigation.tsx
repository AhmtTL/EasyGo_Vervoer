"use client";

import { ChevronRight, Menu, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { Fragment, useState, type ReactNode } from "react";
import { ButtonLink, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Drawer } from "@/components/ui/dialog";
import { Logo } from "@/components/ui/logo";
import { LanguageMenu, ThemeMenu, ThemeSwitcher } from "./preferences";

/** Logo her yerde genel sitenin başlangıç sayfasına götürür. */
export function HomeLogo({ size, priority, className }: { size: 72 | 96; priority?: boolean; className?: string }) {
  const t = useTranslations("nav");
  return (
    <Link href="/" aria-label={t("toHome")} className={cx("block w-fit rounded-[4px] outline-accent", className)}>
      <Logo size={size} priority={priority} />
    </Link>
  );
}

export interface NavItem {
  href: string;
  label: string;
  icon?: LucideIcon;
}

interface SiteHeaderProps {
  items: NavItem[];
  current: string;
  /** Giriş veya açık hesabın bağlantısı */
  account: NavItem;
  requestHref: string;
}

export function SiteHeader({ items, current, account, requestHref }: SiteHeaderProps) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b border-hairline bg-surface">
      <div className="page-gutter mx-auto flex max-w-[90rem] items-center gap-2 py-2 md:py-3">
        <HomeLogo size={72} priority className="mr-2 shrink-0 md:hidden" />
        <HomeLogo size={96} priority className="mr-5 hidden shrink-0 md:block" />
        <nav aria-label={t("nav.main")} className="hidden flex-1 items-center gap-1 xl:flex">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.href === current ? "page" : undefined}
              className="flex min-h-11 items-center rounded-field px-3 hover:bg-subtle active:bg-pressed aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageMenu />
          <span className="hidden xl:block">
            <ThemeMenu />
          </span>
          <ButtonLink href={account.href} variant="quiet" className="max-xl:hidden">
            {account.label}
          </ButtonLink>
          <ButtonLink href={requestHref} className="max-md:hidden">
            {t("actions.request")}
          </ButtonLink>
          <IconButton icon={Menu} label={t("nav.openMenu")} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="xl:hidden" />
        </div>
      </div>
      <Drawer open={open} onOpenChange={setOpen} title={t("nav.menu")}>
        <nav aria-label={t("nav.main")}>
          <ul>
            {[...items, account].map((item) => (
              <li key={item.href}>
                <Link href={item.href} onClick={() => setOpen(false)} aria-current={item.href === current ? "page" : undefined} className="flex min-h-14 items-center justify-between border-b border-hairline font-semibold aria-[current=page]:text-primary">
                  {item.label}
                  <ChevronRight aria-hidden className="size-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <ThemeSwitcher />
        </div>
        <ButtonLink href={requestHref} variant="accent" block onClick={() => setOpen(false)}>
          {t("actions.request")}
        </ButtonLink>
      </Drawer>
    </header>
  );
}

export interface FooterGroup {
  title: string;
  items: NavItem[];
}

export function SiteFooter({ groups }: { groups: FooterGroup[] }) {
  const t = useTranslations("nav");
  return (
    <footer className="bg-navy text-on-navy">
      <div className="page-gutter mx-auto max-w-[90rem] py-10">
        <div className="grid gap-8 md:grid-cols-4">
          <div>
            <HomeLogo size={96} />
            <p className="mt-3 max-w-xs text-on-navy-muted">{t("tagline")}</p>
          </div>
          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className="mb-1 font-semibold">{group.title}</p>
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="inline-flex min-h-11 items-center rounded-[4px] text-on-navy-muted outline-accent hover:text-on-navy hover:underline">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-6 text-label text-on-navy-muted">
          © EasyGo Vervoer · {t("companyDetails")}
        </p>
      </div>
    </footer>
  );
}

/** compact: dar yan menüde yalnız simge görünür, ad ekran okuyucuda ve ipucunda kalır. */
export function Sidebar({ label, items, current, compact }: { label: string; items: NavItem[]; current: string; compact?: boolean }) {
  return (
    <nav aria-label={label} className={cx("bg-navy p-3 text-on-navy-muted", compact ? "w-24" : "w-60")}>
      <div className="mb-3">
        <HomeLogo size={compact ? 72 : 96} />
      </div>
      <ul className="grid gap-1">
        {items.map(({ href, label: text, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={href === current ? "page" : undefined}
              title={compact ? text : undefined}
              className={cx(
                "flex min-h-12 items-center gap-3 rounded-field px-3.5 outline-accent hover:bg-navy-active aria-[current=page]:bg-navy-active aria-[current=page]:font-semibold aria-[current=page]:text-on-navy aria-[current=page]:[&_svg]:text-[#30b7fe]",
                compact && "justify-center",
              )}
            >
              {Icon && <Icon aria-hidden className="size-5 shrink-0" />}
              <span className={compact ? "sr-only" : undefined}>{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function BottomNav({ label, items, current }: { label: string; items: NavItem[]; current: string }) {
  return (
    <nav aria-label={label} className="border-t border-hairline bg-surface px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      <ul className="flex">
        {items.map(({ href, label: text, icon: Icon }) => (
          <li key={href} className="min-w-0 flex-1">
            <Link href={href} aria-current={href === current ? "page" : undefined} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-field text-center text-label font-semibold text-muted max-[22.5rem]:text-[0.75rem] aria-[current=page]:bg-selected aria-[current=page]:text-primary">
              {Icon && <Icon aria-hidden className="size-5" />}
              <span className="max-w-full truncate">{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Breadcrumbs({ items, current }: { items: NavItem[]; current: ReactNode }) {
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("breadcrumbs")}>
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((item) => (
          <Fragment key={item.href}>
            <li>
              <Link href={item.href} className="inline-flex min-h-11 items-center rounded-[4px] text-primary hover:underline">
                {item.label}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight className="size-4 text-muted" />
            </li>
          </Fragment>
        ))}
        <li aria-current="page" className="font-semibold">
          {current}
        </li>
      </ol>
    </nav>
  );
}

interface AccountMenuProps {
  name: string;
  email: string;
  trigger: ReactNode;
  items: (NavItem | { label: string; icon?: LucideIcon; onSelect: () => void })[];
}

export function AccountMenu({ name, email, trigger, items }: AccountMenuProps) {
  const row = "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-field px-3 outline-none data-highlighted:outline-3 data-highlighted:-outline-offset-3 data-highlighted:outline-focus";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-64 rounded-card border border-hairline bg-elevated p-2 shadow-menu">
          <DropdownMenu.Label className="px-3 py-2">
            <span className="block font-semibold">{name}</span>
            <span className="block text-label text-muted">{email}</span>
          </DropdownMenu.Label>
          {items.map((item) => {
            const Icon = item.icon;
            const content = (
              <>
                {Icon && <Icon aria-hidden className="size-5" />}
                {item.label}
              </>
            );
            return "href" in item ? (
              <DropdownMenu.Item key={item.label} asChild>
                <Link href={item.href} className={row}>
                  {content}
                </Link>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item key={item.label} onSelect={item.onSelect} className={row}>
                {content}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
