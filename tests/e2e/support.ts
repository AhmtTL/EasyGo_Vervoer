import type { Page } from "@playwright/test";

export const themes = ["light", "dark"] as const;
export const locales = ["nl", "en", "tr"] as const;

export const prefer = (page: Page, locale: string, theme: string) =>
  page.context().addCookies([
    { name: "easygo_locale", value: locale, domain: "127.0.0.1", path: "/" },
    { name: "easygo_theme", value: theme, domain: "127.0.0.1", path: "/" },
  ]);

/** Sayfa hataları ve React uyum hataları toplanır. */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  return errors;
}
