import { expect, test, type Page } from "@playwright/test";
import { collectErrors, inspect, locales, prefer, themes } from "./support";

const firstHref = async (page: Page, list: string, prefix: string) => {
  await page.goto(list);
  return (await page.locator(`a[href^="${prefix}"]:not([href$="/new"])`).first().getAttribute("href"))!;
};
// Açık tarife ve kural taslağıyla bütün S03 ekranları. Tema ve dil birlikte değişir; her dil ve her tema denenir.
for (const [index, locale] of [...locales, "nl"].entries()) {
  const theme = themes[index % 2]!;
  test(`tarife ve bölge ekranları ${locale} ${theme}: erişilebilirlik, taşma ve dokunma alanı`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    for (const path of ["pricing/versions", "cancellation-policies"]) {
      const response = await page.request.post(`/api/v1/admin/${path}`, { headers: { origin: "http://127.0.0.1:47302", "idempotency-key": crypto.randomUUID() }, data: {} });
      expect(response.ok()).toBe(true);
    }
    await prefer(page, locale, theme);
    const details = [
      await firstHref(page, "/admin/fares/routes", "/admin/fares/routes/"),
      await firstHref(page, "/admin/fares/versions", "/admin/fares/versions/"),
      await firstHref(page, "/admin/settings/areas", "/admin/settings/areas/places/"),
      (await page.locator('a[href^="/admin/settings/areas/"]:not([href*="places"]):not([href$="/new"])').first().getAttribute("href"))!,
    ];
    const problems: unknown[] = [];
    const fares = ["", "/draft", "/test", "/holidays", "/routes", "/routes/new", "/costs", "/versions"].map((path) => `/admin/fares${path}`);
    const rules = ["", "/draft", "/test", "/versions"].map((path) => `/admin/settings/cancellation${path}`);
    for (const path of [...fares, ...rules, "/admin/settings/areas", "/admin/settings/areas/new", "/admin/settings/areas/places/new", ...details, `${details[1]}?published=1`]) {
      await page.goto(path);
      expect(new URL(page.url()).pathname).toBe(path.split("?")[0]);
      problems.push(...(await inspect(page, [320, 390, 768, 1440])).map((problem) => ({ path, problem })));
    }
    expect.soft(problems).toEqual([]);
    expect(errors).toEqual([]);
  });
}
