import { expect, test, type Page } from "@playwright/test";
import { collectErrors, inspect, locales, mailLink, prefer, themes } from "./support";

const firstHref = async (page: Page, list: string) => {
  await page.goto(list);
  return (await page.locator(`table a[href^="${list}/"]`).first().getAttribute("href"))!;
};

for (const theme of themes) {
  for (const locale of locales) {
    test(`panel ekranları ${locale} ${theme}: erişilebilirlik, taşma ve dokunma alanı`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors = collectErrors(page);
      await prefer(page, locale, theme);
      const details = [await firstHref(page, "/admin/customers"), await firstHref(page, "/admin/vehicles"), await firstHref(page, "/admin/settings/users")];
      const problems: unknown[] = [];
      for (const path of ["/admin/customers", "/admin/customers/new", "/admin/vehicles", "/admin/drivers", "/admin/drivers/new", "/admin/settings", "/admin/settings/users", "/admin/settings/users/invite", "/admin/settings/security", "/admin/settings/log", "/admin/settings/preferences", ...details, `${details[1]}/closure`]) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        problems.push(...(await inspect(page, [320, 390, 768, 1440])).map((problem) => ({ path, problem })));
      }
      expect.soft(problems).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("KU-01: kullanıcı listesi masaüstü ve mobil menüden açılır", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/customers");
    if (width === 390) await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Meer" }).click();
    await (width === 390 ? page.locator("main") : page.getByRole("navigation", { name: "Beheer" })).getByRole("link", { name: "Instellingen" }).click();
    await page.getByRole("link", { name: /Gebruikers en rechten/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Gebruikers en rechten");
    await expect(page.getByText("Beheerder 1").locator("visible=true").first()).toBeVisible();
  }
});

test("KU-02: şoför formdan bir kez eklenir; benzer kayıt uyarısı gelir", async ({ page }) => {
  const add = async () => {
    await page.goto("/admin/drivers");
    await page.getByRole("link", { name: "Chauffeur toevoegen" }).click();
    await page.getByLabel("Naam").fill("Elif Kaya");
    await page.getByLabel("Telefoonnummer").fill("06 12345678");
    await page.getByRole("button", { name: "Opslaan" }).click();
  };
  await add();
  await expect(page).toHaveURL(/\/admin\/drivers$/);
  await expect(page.getByRole("row", { name: /Elif Kaya/ })).toHaveCount(1);
  await add();
  await expect(page.getByText("Deze chauffeur staat misschien al in de lijst.")).toBeVisible();
  await page.goto("/admin/drivers");
  await expect(page.getByRole("row", { name: /Elif Kaya/ })).toHaveCount(1);
});

test("EC-32: tek aracın bakımı bağlı işi gösterir ve kaydetmez", async ({ page }) => {
  await page.goto(await firstHref(page, "/admin/vehicles"));
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "In onderhoud" }).click();
  await page.getByRole("button", { name: "Opslaan", exact: true }).click();
  await expect(page.getByText("1 rit staat nog gepland")).toBeVisible();
  await expect(page.getByRole("cell", { name: "EG-TEST-1", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveText("In gebruik");
});

test("KU-03 ve KU-04: davet gönderilir, geri alınır ve bağlantısı çalışmaz", async ({ page, browser }) => {
  const email = `admin-${process.env.E2E_RUN}@example.test`;
  await page.goto("/admin/settings/users/invite");
  await page.getByLabel("E-mailadres").fill(email);
  await page.getByRole("button", { name: "Uitnodiging sturen" }).click();
  await expect(page.getByText(`Uitnodiging verstuurd naar ${email}`)).toBeVisible();
  const link = await mailLink(page, email);
  await page.getByRole("button", { name: `Intrekken: ${email}` }).click();
  await expect(page.getByText("Uitnodiging ingetrokken")).toBeVisible();
  const guest = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const other = await guest.newPage();
  await other.goto(link);
  await expect(other.getByText("Deze uitnodiging is verlopen")).toBeVisible();
  await guest.close();
});

test("KU-05: tek Owner kendi erişimini kapatamaz", async ({ page }) => {
  await page.goto(await firstHref(page, "/admin/settings/users"));
  await page.getByRole("switch", { name: /Toegang/ }).click();
  await page.getByRole("button", { name: "Opslaan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Toegang sluiten" }).click();
  await expect(page.getByText("Dit is de enige actieve eigenaar.")).toBeVisible();
  await page.goto("/admin/customers");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Klanten");
});

test("yönetim menüsü ve logosu genel siteye götürür", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/admin/customers");
    await page.getByRole("link", { name: "EasyGo Vervoer, naar de startpagina" }).filter({ visible: true }).click();
    await expect(page).toHaveURL("/");
  }
  await page.goto("/admin/customers");
  await page.getByRole("button", { name: /^Account/ }).filter({ visible: true }).click();
  await page.getByRole("menuitem", { name: "Website" }).click();
  await expect(page).toHaveURL("/");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/customers");
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("link", { name: "Website" }).click();
  await expect(page).toHaveURL("/");
});
