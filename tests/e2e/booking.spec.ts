import { expect, test, type Page } from "@playwright/test";
import { addDays } from "@/domain/local-time";
import { createFormat } from "@/i18n/format";
import { choose, collectErrors, consent, inspect, locales, mailLink, pickDate, pickMoment, prefer, themes } from "./support";

const format = createFormat("nl");
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

async function quoteTrip(page: Page) {
  await consent(page);
  await page.goto("/reserveren");
  await choose(page, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(page, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(page);
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await page.getByRole("button", { name: "Verder met aanvraag" }).click();
  await expect(heading(page)).toHaveText("Wie kunnen we bereiken?");
}
async function fillDetails(page: Page, email: string) {
  await page.getByLabel("Naam").fill("Sara de Vries");
  await page.getByLabel("E-mailadres").fill(email);
  await page.getByLabel("Telefoonnummer").fill("06 12 34 56 78");
  await page.getByText("Online na bevestiging").click();
  await page.getByRole("button", { name: "Verder naar controleren" }).click();
  await expect(heading(page)).toHaveText("Klopt alles?");
}
const address = (name: string) => `${name}-${process.env.E2E_RUN}@example.test`;

test("Flow 01: fiyat, bilgiler, kontrol, talep, e-postadaki bağlantı ve geri çekme", async ({ page }) => {
  const errors = collectErrors(page);
  const email = address("flow01");
  await quoteTrip(page);
  await page.getByRole("button", { name: "Verder naar controleren" }).click();
  await expect(page.getByText("Controleer 4 velden")).toBeVisible();
  await fillDetails(page, email);
  await page.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(page.getByText("Vink dit vakje aan om verder te gaan.")).toBeVisible();
  await page.getByRole("checkbox", { name: /akkoord/ }).check();
  await page.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(heading(page)).toHaveText("We hebben uw aanvraag ontvangen");
  await expect(page.locator("main")).toContainText("Wacht op onze bevestiging");
  const token = new URL(page.url()).hash;
  // Talep ulaştıktan sonra kişisel bilgi sekmede kalmaz.
  expect(await page.evaluate(() => sessionStorage.getItem("easygo_trip"))).not.toContain("Sara");

  const link = await mailLink(page, email);
  expect(new URL(link).hash).toBe(token);
  await page.goto(link);
  await expect(heading(page)).toHaveText("We bekijken uw aanvraag");
  await page.getByRole("button", { name: "Aanvraag intrekken" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Aanvraag intrekken" }).click();
  await expect(heading(page)).toHaveText("Uw aanvraag is ingetrokken");
  await page.reload();
  await expect(heading(page)).toHaveText("Uw aanvraag is ingetrokken");
  expect(errors).toEqual([]);
});

test("Flow 01b: Schiphol'e varış saatiyle alış önceki güne düşer ve yön değişir", async ({ page }) => {
  await consent(page);
  await page.goto("/reserveren?naar=schiphol");
  await expect(page.getByText("Hoe laat wilt u op Schiphol zijn?")).toBeVisible();
  await choose(page, "Ophaallocatie", "station b", /Station Baarn/);
  const date = await pickDate(page);
  await page.getByRole("group", { name: "Uur" }).getByRole("radio", { name: "00" }).locator("xpath=..").click();
  await page.getByRole("group", { name: "Minuten" }).getByRole("radio", { name: "20" }).locator("xpath=..").click();
  await page.getByRole("button", { name: "Tijd gebruiken" }).click();
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.getByText("Let op: we halen u op de dag ervoor op")).toBeVisible();
  await expect(page.locator("main")).toContainText(`Ophalen op ${format.dateFull(addDays(date, -1))} · 23:20. Aankomst op ${format.dateFull(date)} · 00:20.`);
  await expect(page.locator("main")).toContainText("€ 135,00");
  await page.getByText("Van Schiphol", { exact: true }).click();
  await expect(page.getByText(/Uw chauffeur wacht op deze plek/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Bestemming" })).toHaveValue("Station Baarn");
  await expect(page.locator("main")).not.toContainText("€ 135,00");
});

test("EC-03: yetişilemeyen dönüş işaretlenir, önerilen saat bir dokunuşla alınır; ek yolculuk tekrarlanır ve silinir", async ({ page }) => {
  await consent(page);
  await page.goto("/reserveren");
  const card = (name: string) => page.locator("form#rit > div").filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });
  await choose(page, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(page, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(page);
  await page.getByRole("button", { name: "Terugrit toevoegen" }).click();
  await pickMoment(page, card("Terugrit"), "14:30");
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(card("Terugrit")).toContainText("Uw heenrit is dan nog bezig. Kies 14:45 of later.");
  await expect(card("Heenrit")).not.toContainText("nog bezig");
  await card("Terugrit").getByRole("button", { name: "Kies 14:45" }).click();
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.locator("main")).toContainText("€ 120,00");

  await page.getByRole("button", { name: "Herhalen op andere dag" }).click();
  await pickMoment(page, card("Extra rit 1"), "14:45", 9);
  // Tamamlanan yolculuklar özetlenir, düzenlenen açık kalır.
  await expect(page.getByRole("combobox")).toHaveCount(2);
  await page.getByRole("button", { name: "Bereken ritprijs" }).click();
  await expect(page.locator("main")).toContainText("€ 180,00");
  await page.getByRole("button", { name: "Extra rit 1 verwijderen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rit verwijderen" }).click();
  await expect(card("Extra rit 1")).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(4);
});

test("Flow 07, EC-28: süre dolunca yeni fiyat ve yeni kabul istenir; dil değişimi süreyi uzatmaz", async ({ page }) => {
  await page.clock.install();
  await quoteTrip(page);
  await fillDetails(page, address("flow07"));
  await page.clock.fastForward("10:00");
  await expect(page.getByText("Deze prijs geldt nog 5 minuten")).toBeVisible();
  await page.getByRole("button", { name: /^NL/ }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByText("This price is valid for 5 more minutes")).toBeVisible();
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.clock.fastForward("06:00");
  await expect(page.getByText("Your price has expired")).toBeVisible();
  await page.getByRole("button", { name: "Get a new price" }).click();
  await expect(page.getByText("This price is valid for 15 more minutes")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I accept/ })).not.toBeChecked();
  await expect(page.locator("main")).toContainText("flow07-");
});

test("Flow 09: yanıt kaybolunca yeniden gönderim aynı talebi bulur; ikinci sekme ikinci talep açamaz", async ({ page, context }) => {
  await quoteTrip(page);
  await fillDetails(page, address("flow09"));
  const draft = await page.evaluate(() => sessionStorage.getItem("easygo_trip")!);
  // İstek sunucuya ulaşır, yanıt yolda kaybolur.
  await page.route("**/api/v1/bookings", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("checkbox", { name: /akkoord/ }).check();
  await page.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(page.getByText("Versturen is niet gelukt")).toBeVisible();
  await page.unroute("**/api/v1/bookings");
  await page.reload();
  await page.getByRole("checkbox", { name: /akkoord/ }).check();
  await page.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(heading(page)).toHaveText("We hebben uw aanvraag ontvangen");

  const second = await context.newPage();
  await second.addInitScript((value) => sessionStorage.setItem("easygo_trip", value), draft.replace("Sara de Vries", "Iemand anders"));
  await second.goto("/reserveren/controleren");
  await second.getByRole("checkbox", { name: /akkoord/ }).check();
  await second.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(second.getByText("We hebben uw aanvraag al")).toBeVisible();
});

test("404: site sayfası yol gösterir; giriş yapmayan kişi panel adresinde girişe yönlenir", async ({ page }) => {
  await consent(page);
  expect((await page.goto("/bestaat-niet"))!.status()).toBe(404);
  await expect(heading(page)).toHaveText("Deze pagina bestaat niet");
  await page.locator("main").getByRole("link", { name: "Naar de homepage" }).click();
  await expect(page).toHaveURL("/");
  for (const path of ["/admin", "/admin/customers", "/admin/bestaat-niet"]) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect([path, response.status(), new URL(response.headers().location!, page.url()).pathname]).toEqual([path, 307, "/admin/login"]);
  }
});

test("rezervasyon adımları: üç dil, iki tema, erişilebilirlik ve taşma", async ({ page }) => {
  test.setTimeout(240_000);
  const email = address("ekran");
  await quoteTrip(page);
  await fillDetails(page, email);
  const problems: unknown[] = [];
  const look = async (path?: string) => {
    for (const theme of themes) {
      for (const locale of locales) {
        await prefer(page, locale, theme);
        await (path ? page.goto(path) : page.reload());
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        problems.push(...(await inspect(page, [320, 390, 768, 1440])).map((problem) => ({ at: path ?? "ontvangen", locale, theme, problem })));
      }
    }
    await prefer(page, "nl", "light");
  };
  for (const path of ["/reserveren", "/reserveren/gegevens", "/reserveren/controleren"]) await look(path);
  await page.goto("/reserveren/controleren");
  await page.getByRole("checkbox", { name: /akkoord/ }).check();
  await page.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(heading(page)).toHaveText("We hebben uw aanvraag ontvangen");
  await look();
  expect(problems).toEqual([]);
});
