export const locales = ["nl", "en", "tr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "nl";

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

export const LOCALE_COOKIE = "easygo_locale";
export const THEME_COOKIE = "easygo_theme";

/** Dil adları kendi dilinde yazılır. */
export const localeNames: Record<Locale, string> = { nl: "Nederlands", en: "English", tr: "Türkçe" };

export const parseLocale = (value: string | undefined): Locale => locales.find((item) => item === value) ?? defaultLocale;
export const parseTheme = (value: string | undefined): Theme => themes.find((item) => item === value) ?? "system";
