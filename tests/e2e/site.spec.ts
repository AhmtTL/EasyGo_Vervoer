import { expect, test } from "@playwright/test";
import { choose, collectErrors, consent, inspect, locales, pickMoment, prefer, themes } from "./support";

const pages = ["/", "/diensten", "/tarieven", "/over-ons", "/contact", "/werkgebied", "/schiphol", "/veelgestelde-vragen", "/klachten", "/annuleren", "/voorwaarden", "/privacy", "/cookies", "/reserveren", "/reserveren/offerte", "/aanvraag", "/aanvraag/link", "/bestaat-niet"];


for (const theme of themes) {
  for (const locale of locales) {
    test(`site ekranları ${locale} ${theme}: erişilebilirlik, taşma ve dokunma alanı`, async ({ page }) => {
      test.setTimeout(180_000);
      const errors = collectErrors(page);
      await prefer(page, locale, theme);
      const problems: unknown[] = [];
      for (const path of pages) {
        // Çerez bandı ilk iki sayfada açık, sonra kapalı ölçülür.
        if (path === "/tarieven") await consent(page);
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        problems.push(...(await inspect(page, [320, 390, 768, 1440])).map((problem) => ({ path, problem })));
      }
      expect.soft(problems).toEqual([]);
      // 404 adresi ve bilinmeyen bağlantı bilerek 404 döner.
      expect(errors.filter((error) => !/status of 404/.test(error))).toEqual([]);
    });
  }
}

test("logolar ve menü: üst bölüm, alt bölüm ve bütün site bağlantıları çalışır", async ({ page }) => {
  await consent(page);
  for (const landmark of ["banner", "contentinfo"] as const) {
    await page.goto("/diensten");
    await page.getByRole(landmark).getByRole("link", { name: "EasyGo Vervoer, naar de startpagina" }).filter({ visible: true }).click();
    await expect(page).toHaveURL("/");
  }
  const links = await page.locator("a[href^='/']").evaluateAll((nodes) => [...new Set(nodes.map((node) => node.getAttribute("href")!))]);
  expect(links.length).toBeGreaterThan(12);
  for (const href of links) expect((await page.request.get(href)).status(), href).toBe(200);
});

test("AC-01, EC-01: QR adresi formu açar; girişler ve duraklar dil ve sayfa geçişinde korunur", async ({ page }) => {
  await consent(page);
  await page.goto("/reserveren");
  await expect(page.getByLabel("E-mailadres")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Ophaallocatie" }).click();
  await page.getByRole("option", { name: /Station Baarn/ }).click();
  await choose(page, "Bestemming", "utrecht c", /Utrecht Centraal/);
  for (const [query, option] of [["brink", /Brink/], ["raadhuis", /Raadhuisplein/]] as const) {
    await page.getByRole("button", { name: "Tussenstop toevoegen" }).click();
    await choose(page, query === "brink" ? "Tussenstop 1" : "Tussenstop 2", query, option);
  }
  await page.getByRole("button", { name: /Raadhuisplein.* omhoog/ }).click();
  const stops = page.getByRole("list", { name: "Tussenstops" }).getByRole("listitem");
  await expect(stops).toHaveText([/Raadhuisplein, Soest/, /Brink, Baarn/]);

  await page.getByRole("button", { name: /^NL/ }).click();
  await page.getByRole("menuitemradio", { name: "Türkçe" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nereye ve ne zaman gitmek istiyorsunuz?");
  await expect(page.getByRole("combobox", { name: "Varış" })).toHaveValue("Utrecht Merkez İstasyonu");
  await page.getByRole("link", { name: "İletişim" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("İletişim");
  await page.goBack();
  await expect(page.getByRole("list", { name: "Ara duraklar" }).getByRole("listitem")).toHaveText([/Raadhuisplein, Soest/, /Brink, Baarn/]);
  expect(new URL(page.url()).search).toBe("");
});

test("EC-01: ana sayfadaki rota rezervasyon sayfasında hesaplanır, adreste bilgi yoktur", async ({ page }) => {
  await consent(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.getByText("Controleer 4 velden")).toBeVisible();
  await choose(page, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(page, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(page);
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page).toHaveURL("/reserveren");
  await expect(page.getByText("Totaal incl. btw").locator("xpath=following-sibling::p")).toHaveText("€ 60,00");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Bestemming" })).toHaveValue("Utrecht Centraal");
});

test("EC-02, EC-26: rota yoksa fiyat yerine teklif yolu açılır ve rota teklif isteğine taşınır", async ({ page }) => {
  await consent(page);
  await page.goto("/reserveren");
  await choose(page, "Ophaallocatie", "brink", /Brink/);
  await choose(page, "Bestemming", "brink", /Brink/);
  await pickMoment(page);
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.getByText("Kies een ander adres dan het vorige")).toBeVisible();
  await choose(page, "Bestemming", "parkstraat", /Parkstraat/);
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.getByText("We vinden geen route tussen deze adressen.")).toBeVisible();
  await expect(page.getByText("€")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Bestemming" })).toHaveValue("Parkstraat");
  await page.getByRole("link", { name: "Offerte aanvragen" }).click();
  await expect(page.getByRole("form", { name: "Offerte aanvragen" })).toContainText(/Brink.*Parkstraat/);
  await page.getByRole("button", { name: "Offerte aanvragen" }).click();
  await expect(page.getByText("Controleer 3 velden")).toBeVisible();
  await page.getByLabel("Naam").fill("Sara de Vries");
  await page.getByLabel("E-mailadres").fill("offerte-e2e@example.test");
  await page.getByLabel("Telefoonnummer").fill("06 12 34 56 78");
  await page.getByRole("button", { name: "Offerte aanvragen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We hebben uw offerteaanvraag ontvangen");
  await expect(page.getByText(/^OF-\d+$/)).toBeVisible();
});

test("adres hizmeti yanıt vermezse giriş kalır ve teklif yolu görünür", async ({ page }) => {
  await consent(page);
  await page.route("**/locations/suggest**", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/reserveren");
  await page.getByRole("combobox", { name: "Bestemming" }).fill("Dorpsweg 3");
  await expect(page.getByText("Adressen zoeken lukt nu niet")).toBeVisible();
  await page.getByRole("button", { name: "Vraag een offerte aan" }).click();
  await expect(page.getByRole("form", { name: "Offerte aanvragen" })).toContainText("Dorpsweg 3");
  await expect(page.getByRole("button", { name: "Offerte aanvragen" })).toBeDisabled();
});

test("iletişim mesajı yerelde teslim edilir", async ({ page }) => {
  await consent(page);
  const marker = `Vraag ${Date.now()}`;
  await page.goto("/contact");
  await page.getByRole("button", { name: "Bericht versturen" }).click();
  await expect(page.getByText("Controleer 3 velden")).toBeVisible();
  await page.getByLabel("Naam").fill("Sara");
  await page.getByLabel("E-mailadres").fill("sara-e2e@example.test");
  await page.getByLabel("Uw bericht").fill(marker);
  await page.getByRole("button", { name: "Bericht versturen" }).click();
  await expect(page.getByText("Uw bericht is verstuurd")).toBeVisible();
  await expect
    .poll(async () => ((await (await page.request.get(`http://127.0.0.1:47825/api/v1/search?query=${encodeURIComponent(`"${marker}"`)}`)).json()) as { messages: { To: { Address: string }[] }[] }).messages.map((message) => message.To[0]!.Address), { timeout: 15_000 })
    .toEqual(["info@easygo.test"]);
});

test("çerez seçimi bandı kapatır ve tercih sayfasında görünür", async ({ page }) => {
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Cookies op deze website" });
  await banner.getByRole("button", { name: "Alles toestaan" }).click();
  await expect(banner).toHaveCount(0);
  await page.goto("/cookies");
  await expect(page.getByRole("switch", { name: /Statistiek/ })).toBeChecked();
  await expect(banner).toHaveCount(0);
});
