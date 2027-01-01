"use client";

import { Check, ChevronDown, Globe, Monitor, Moon, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { LOCALE_COOKIE, localeNames, locales, THEME_COOKIE, type Locale, type Theme } from "@/i18n/config";

const remember = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
};

const ThemeContext = createContext<[Theme, (theme: Theme) => void]>(["system", () => undefined]);
export const useTheme = () => useContext(ThemeContext);
export const rememberLocale = (locale: Locale) => remember(LOCALE_COOKIE, locale);

/** İlk değer sunucudaki çerezden gelir; sayfa yanlış temayla açılıp değişmez. */
export function ThemeProvider({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(initial);
  const change = (next: Theme) => {
    setTheme(next);
    remember(THEME_COOKIE, next);
    document.documentElement.dataset.theme = next;
  };
  return <ThemeContext value={[theme, change]}>{children}</ThemeContext>;
}

const icons = { system: Monitor, light: Sun, dark: Moon };

export function ThemeSwitcher() {
  const t = useTranslations("preferences");
  const [theme, setTheme] = useTheme();
  return (
    <Segmented
      label={t("theme")}
      value={theme}
      onChange={setTheme}
      options={(["system", "light", "dark"] as const).map((value) => ({ value, label: t(value), icon: icons[value] }))}
    />
  );
}

const menu = "z-50 min-w-48 rounded-card border border-hairline bg-elevated p-2 shadow-menu";
const item =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-field px-3 outline-none data-highlighted:outline-3 data-highlighted:-outline-offset-3 data-highlighted:outline-focus data-[state=checked]:bg-selected data-[state=checked]:font-semibold data-[state=checked]:text-primary";

/** Üst bölümdeki simge düğmesi. */
export function ThemeMenu() {
  const t = useTranslations("preferences");
  const [theme, setTheme] = useTheme();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton icon={icons[theme]} label={`${t("theme")}: ${t(theme)}`} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={menu}>
          <DropdownMenu.RadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
            {(["system", "light", "dark"] as const).map((value) => {
              const Icon = icons[value];
              return (
                <DropdownMenu.RadioItem key={value} value={value} className={item}>
                  <Icon aria-hidden className="size-5" />
                  {t(value)}
                </DropdownMenu.RadioItem>
              );
            })}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Dil değişince yalnız sunucu metinleri yenilenir; form durumu ve adres korunur. */
export function LanguageMenu() {
  const t = useTranslations("preferences");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const change = (next: Locale) => {
    rememberLocale(next);
    startTransition(() => router.refresh());
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-busy={pending || undefined} className="inline-flex min-h-11 items-center gap-2 rounded-field border border-outline bg-surface px-[13px] text-label font-semibold hover:bg-subtle">
        <Globe aria-hidden className="size-5" />
        {locale.toUpperCase()}
        <span className="sr-only">
          , {t("language")}: {localeNames[locale]}
        </span>
        <ChevronDown aria-hidden className="size-4 text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={menu}>
          <DropdownMenu.RadioGroup value={locale} onValueChange={(value) => change(value as Locale)}>
            {locales.map((value) => (
              <DropdownMenu.RadioItem key={value} value={value} lang={value} className={item}>
                <span className="flex-1">{localeNames[value]}</span>
                <DropdownMenu.ItemIndicator>
                  <Check aria-hidden className="size-5" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
