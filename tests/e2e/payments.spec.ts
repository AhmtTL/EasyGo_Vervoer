import { expect, test, type Page } from "@playwright/test";
import { collectErrors, customer, heading, inspect, locales, mailLink, openRequest, prefer, themes } from "./support";

const address = (name: string) => `${name}-${process.env.E2E_RUN}@example.test`;
const confirm = async (page: Page, ref: string) => {
  await openRequest(page, ref);
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(heading(page)).toHaveText(`Rit ${ref}`);
};

test("Flow 01: müşteri iletideki bağlantıyla öder, faturayı indirir ve yönetici ödemeyi görür", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const { guest, ref } = await customer(page, address("odeme"), "14:00", 12);
  await confirm(page, ref);
  let link = "";
  await expect(async () => expect((link = await mailLink(guest, address("odeme")))).toContain("/betalen#")).toPass({ timeout: 20_000 });
  await guest.goto(link);
  await expect(heading(guest)).toHaveText(/^Betaal €/);
  expect(await inspect(guest, [320, 390, 768, 1440])).toEqual([]);

  // Vazgeçen müşteri aynı bağlantıyla yeniden öder; yolculuk onaylı kalır.
  await guest.getByRole("button", { name: "Verder naar betalen" }).click();
  await guest.getByRole("button", { name: "Afgebroken door klant" }).click();
  await expect(heading(guest)).toHaveText("U heeft niet betaald");
  await guest.getByRole("button", { name: "Alsnog betalen" }).click();
  await guest.getByRole("button", { name: "Betaald", exact: true }).click();
  await expect(heading(guest)).toHaveText("Uw betaling is ontvangen");
  const invoice = guest.getByRole("button", { name: /^Factuur .* downloaden/ });
  await expect(invoice).toBeVisible();
  await expect(async () => {
    const download = guest.waitForEvent("download", { timeout: 2_000 });
    await invoice.click();
    expect((await download).suggestedFilename()).toMatch(/^\d{4}-\d{4}\.pdf$/);
  }).toPass({ timeout: 20_000 });
  expect(await inspect(guest, [390, 1440])).toEqual([]);
  await guest.goto("/");
  await guest.goto(link);
  await expect(heading(guest)).toHaveText("Uw betaling is ontvangen");

  await page.goto(`/admin/payments?q=${ref}`);
  await expect(page.getByRole("row", { name: new RegExp(ref) })).toContainText("Betaald");
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link").click();
  await expect(heading(page)).toHaveText(`Betaling ${ref}`);
  await page.getByRole("link", { name: /^Openen ?: / }).click();
  await expect(page.getByRole("link", { name: "Pdf openen" })).toBeVisible();
  expect(await inspect(page, [320, 390, 768, 1440])).toEqual([]);
  expect(errors).toEqual([]);
});

test("Flow 01b: kart ödemesi takside kaydedilir, ikinci kez kaydedilemez", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  const { ref } = await customer(page, address("takside"), "14:00", 11, "pin"); // 6 ve 13. gün, müsaitlik testinin kapattığı haftanın günüdür.
  await confirm(page, ref);
  await expect(page.getByText("Betalen in de taxi").first()).toBeVisible();
  await page.goto(`/admin/payments?q=${ref}`);
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link", { name: /^Vastleggen/ }).click();
  await expect(heading(page)).toHaveText("Betaling in de taxi vastleggen");
  const form = page.url();
  await page.getByRole("button", { name: "Betaling vastleggen" }).click();
  await expect(page.getByText("Vul het nummer van de pinbon in")).toBeVisible();
  expect(await inspect(page, [320, 390, 768, 1440])).toEqual([]);
  await page.getByLabel("Nummer op de pinbon").fill(`B-${process.env.E2E_RUN}`);
  await page.getByRole("checkbox", { name: /pinapparaat/ }).check();
  await page.getByRole("button", { name: "Betaling vastleggen" }).click();
  await expect(page.getByText(/€\s[\d,.]+ vastgelegd/)).toBeVisible();
  await page.goto(form);
  await expect(page.getByText("Deze rit is al betaald")).toBeVisible();
  await page.goto("/admin/payments/day");
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toBeVisible();
  await page.getByLabel("Geteld bedrag").fill("1,00");
  await page.getByRole("button", { name: "Dag afsluiten" }).click();
  await expect(page.getByText("Leg het verschil kort uit")).toBeVisible();
  expect(errors).toEqual([]);
});

test("mali ekranlar üç dilde ve iki temada sığar", async ({ page }) => {
  test.setTimeout(180_000);
  for (const locale of locales) {
    await prefer(page, locale, themes[locales.indexOf(locale) % 2]!);
    for (const path of ["/admin/payments", "/admin/payments/day", "/admin/invoices"]) {
      await page.goto(path);
      expect(await inspect(page, [320, 768, 1440]), `${locale} ${path}`).toEqual([]);
    }
  }
});

test("bilinmeyen ödeme bağlantısı ve ödeme numarası bilgi sızdırmaz", async ({ page }) => {
  await page.goto("/betalen#bilinmeyen-baglanti-anahtari");
  await expect(heading(page)).toHaveText("Deze betaallink werkt niet meer");
  await page.goto("/betalen/terug?poging=00000000-0000-4000-8000-000000000000");
  await expect(heading(page)).toHaveText("Deze betaallink werkt niet meer");
});
