import { expect, test } from "@playwright/test";
import { collectErrors } from "./support";

// Yayın bütün tarifeyi değiştirir; akışlar aynı veritabanında sırayla koşar.
test.describe.configure({ mode: "default" });

test("AC-02: tarife taslağı kaydedilir, karşılaştırılır ve yayımlanır", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/admin/fares");
  await expect(page.getByText("Versie 1 is actief")).toBeVisible();
  await expect(page.getByText("€ 60,00").first()).toBeVisible();
  await page.getByRole("button", { name: "Nieuw concept" }).click();
  await expect(page).toHaveURL(/\/fares\/draft$/);
  await page.getByLabel("Prijs per kilometer", { exact: true }).fill("abc");
  await page.getByLabel("Ingangsdatum").fill("");
  await page.getByRole("button", { name: "Concept opslaan" }).click();
  await expect(page.getByText("Controleer 2 velden")).toBeVisible();
  await page.getByLabel("Prijs per kilometer", { exact: true }).fill("3,50");
  await page.getByLabel("Ingangsdatum").fill(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Amsterdam" }));
  await page.getByRole("button", { name: "Prijs testen" }).click();
  await expect(page).toHaveURL(/\/fares\/test$/);
  await expect(page.getByText("€ 70,00").locator("visible=true").first()).toBeVisible();
  await page.getByLabel("Afstand in km").fill("40");
  await page.getByRole("button", { name: "Vergelijken" }).click();
  await expect(page.getByText("€ 140,00").locator("visible=true").first()).toBeVisible();
  await page.getByRole("button", { name: "Tarief publiceren" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publiceren", exact: true }).click();
  await expect(page.getByText("Versie 2 is gepubliceerd")).toBeVisible();
  await page.goto("/admin/fares");
  await expect(page.getByText("Versie 2 is actief")).toBeVisible();
  // Beklenen 422 yanıtı konsola yazılır; başka hata olmamalıdır.
  expect(errors.filter((error) => !error.includes("422"))).toEqual([]);
});

test("AC-11: sabit rota taslağa eklenir ve çakışma görünür", async ({ page }) => {
  const add = async (from: string, to: string, price: string) => {
    await page.goto("/admin/fares/routes/new");
    for (const [label, name] of [["Van", from], ["Naar", to]] as const) {
      await page.getByRole("combobox", { name: label, exact: true }).click();
      await page.getByRole("option", { name, exact: true }).click();
    }
    await page.getByLabel("Vaste prijs incl. btw").fill(price);
    await page.getByRole("button", { name: "Opslaan in concept" }).click();
  };
  await add("Soest", "Hilversum", "35,00");
  await expect(page).toHaveURL(/\/fares\/routes$/);
  await expect(page.getByRole("row", { name: /Soest ↔ Hilversum/ }).first()).toContainText("€ 35,00");
  await add("Hilversum", "Soest", "30,00");
  await expect(page.getByText("Deze route bestaat al in dezelfde periode.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Andere route openen" })).toBeVisible();
});

test("AC-16: K2 €18 olur; yayın sonrası yeni kural etkindir", async ({ page }) => {
  await page.goto("/admin/settings/cancellation");
  await page.getByRole("button", { name: "Nieuw concept" }).click();
  await page.getByLabel("K2 Maximum").fill("18,00");
  await expect(page.getByText("Lager dan de trede ervoor")).toHaveCount(0);
  await page.getByRole("button", { name: "Regels testen" }).click();
  await expect(page).toHaveURL(/\/cancellation\/test$/);
  await page.getByLabel("Ritprijs", { exact: true }).fill("170,00");
  await page.getByRole("button", { name: "Vergelijken" }).click();
  await expect(page.getByText("Maximaal € 20,00")).toBeVisible();
  await expect(page.getByText("Maximaal € 18,00")).toBeVisible();
  await page.getByRole("button", { name: "Regels publiceren" }).click();
  await expect(page.getByRole("dialog")).toContainText("K2: € 20,00 wordt € 18,00.");
  await page.getByRole("dialog").getByRole("button", { name: "Publiceren", exact: true }).click();
  await expect(page.getByText("De nieuwe regels zijn actief")).toBeVisible();
});

test("maliyet boşken sonuç bilinmiyor; girilince hesaplanır", async ({ page }) => {
  await page.goto("/admin/fares/costs");
  await expect(page.getByText("Resultaat is onbekend")).toBeVisible();
  await page.getByLabel("Kosten per gereden kilometer").fill("0,40");
  await page.getByLabel("Kosten per werkuur").fill("24,00");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("Geschat resultaat")).toBeVisible();
  await expect(page.getByText("Resultaat is onbekend")).toHaveCount(0);
});
