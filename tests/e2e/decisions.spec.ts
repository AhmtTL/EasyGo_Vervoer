import { expect, test, type Page } from "@playwright/test";
import { addDays, today } from "@/domain/local-time";
import { choose, collectErrors, consent, inspect, mailLink, pickMoment, prefer } from "./support";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const address = (name: string) => `${name}-${process.env.E2E_RUN}@example.test`;

/** Müşterinin talebi, panel oturumu olmayan ayrı bir tarayıcıdan gelir. */
async function customer(page: Page, email: string, time: string, days: number) {
  const context = await page.context().browser()!.newContext({ storageState: { cookies: [], origins: [] }, baseURL: "http://127.0.0.1:47302" });
  const guest = await context.newPage();
  await consent(guest);
  await guest.goto("/reserveren");
  await choose(guest, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(guest, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(guest, undefined, time, days);
  await guest.getByRole("button", { name: "Bereken ritprijs" }).click();
  await guest.getByRole("button", { name: "Verder met aanvraag" }).click();
  await guest.getByLabel("Naam").fill("Sara de Vries");
  await guest.getByLabel("E-mailadres").fill(email);
  await guest.getByLabel("Telefoonnummer").fill("06 12 34 56 78");
  await guest.getByText("Online na bevestiging").click();
  await guest.getByRole("button", { name: "Verder naar controleren" }).click();
  await guest.getByRole("checkbox", { name: /akkoord/ }).check();
  await guest.getByRole("button", { name: "Rit aanvragen" }).click();
  await expect(heading(guest)).toHaveText("We hebben uw aanvraag ontvangen");
  const ref = /EG-\d+/.exec((await guest.locator("main").textContent())!)![0];
  return { guest, ref, link: guest.url().replace("/reserveren/ontvangen", "/aanvraag") };
}
const openRequest = async (page: Page, ref: string) => {
  await page.goto("/admin/requests");
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link").click();
  await expect(heading(page)).toHaveText(new RegExp(ref));
};

test("Flow 02: yönetici onaylar, çakışan talebe başka saat önerir, müşteri kabul eder", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  const first = await customer(page, address("onay"), "14:00", 8);
  const second = await customer(page, address("oneri"), "14:15", 8);
  await openRequest(page, first.ref);
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(heading(page)).toHaveText(`Rit ${first.ref}`);

  await openRequest(page, second.ref);
  await expect(page.getByText(`Deze rit botst met ${first.ref}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Rit bevestigen" })).toBeDisabled();
  await page.getByRole("link", { name: "Andere tijd voorstellen" }).click();
  await page.getByRole("radio", { name: "17:15" }).locator("xpath=..").click();
  await expect(page.getByText("30 minuten")).toBeVisible();
  await page.getByRole("button", { name: "Voorstel versturen" }).click();
  await expect(page.getByRole("button", { name: "Voorstel intrekken" })).toBeVisible();

  const { guest } = second;
  await guest.goto(second.link);
  await expect(heading(guest)).toHaveText("Kunt u ook om 17:15?");
  expect(await inspect(guest, [320, 390, 768, 1440])).toEqual([]);
  await guest.getByRole("button", { name: "Ja, 17:15 is goed" }).click();
  await guest.getByRole("dialog").getByRole("button", { name: "Ja, accepteren" }).click();
  await expect(heading(guest)).toHaveText("Uw rit is bevestigd");
  await page.goto("/admin/requests?tab=all");
  await expect(page.getByRole("row", { name: new RegExp(second.ref) })).toContainText("Bevestigd");
  expect(errors).toEqual([]);
});

test("Flow 08: müşteri öneriyi reddeder, zaman boşalır ve rota yeni talebe aktarılır", async ({ page }) => {
  test.setTimeout(120_000);
  const { guest, ref, link } = await customer(page, address("ret"), "14:00", 9);
  await openRequest(page, ref);
  await page.getByRole("link", { name: "Andere tijd voorstellen" }).click();
  await page.getByRole("radio", { name: "16:00" }).locator("xpath=..").click();
  await page.getByRole("button", { name: "Voorstel versturen" }).click();
  await expect(page.getByRole("button", { name: "Voorstel intrekken" })).toBeVisible();
  await expect(async () => expect(await mailLink(guest, address("ret"))).toContain("/aanvraag#")).toPass();
  await guest.goto(link);
  await guest.reload();
  await guest.getByRole("button", { name: "Nee, dit past niet" }).click();
  await guest.getByRole("dialog").getByRole("button", { name: "Voorstel afwijzen" }).click();
  await expect(heading(guest)).toHaveText("U heeft het voorstel afgewezen");
  await guest.getByRole("button", { name: "Andere tijd kiezen" }).click();
  await expect(guest.getByRole("combobox", { name: "Bestemming" })).toHaveValue("Utrecht Centraal");
  await page.goto(`/admin/calendar?view=day&date=${addDays(today(), 9)}`);
  await expect(page.locator("main")).not.toContainText(ref);
});

test("Flow 04: telefonla alınan yolculuk beş adımda girilir ve takvimde görünür", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await page.goto("/admin/requests/new");
  await page.getByRole("button", { name: "Nieuwe klant maken" }).click();
  await page.getByLabel("Naam").fill("Bel Klant");
  await page.getByLabel("Telefoonnummer").fill("06 98 76 54 32");
  await page.getByLabel("E-mailadres").fill(address("bel"));
  await page.getByRole("button", { name: "Verder naar ritten" }).click();
  await choose(page, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(page, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(page, undefined, "09:00", 10);
  await page.getByRole("button", { name: "Verder naar planning" }).click();
  await expect(page.getByText("Er is genoeg tijd voor en na deze rit.")).toBeVisible();
  await page.getByRole("button", { name: "Verder naar prijs" }).click();
  await page.getByLabel("Ritprijs incl. btw").fill("50,00");
  await page.getByRole("button", { name: "Verder naar akkoord" }).click();
  await expect(page.getByText("Vul een reden in")).toBeVisible();
  await page.getByLabel("Reden voor andere prijs").fill("Vaste klant");
  await page.getByRole("button", { name: "Verder naar akkoord" }).click();
  await page.getByText("Contant in de taxi").click();
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(page.getByText("Zonder akkoord van de klant kunt u de rit niet bevestigen")).toBeVisible();
  await page.getByRole("checkbox", { name: /De klant is akkoord/ }).check();
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(page.getByRole("heading", { name: "De rit staat in de agenda" })).toBeVisible();
  await page.getByRole("link", { name: "Rit bekijken" }).click();
  await expect(page.locator("main")).toContainText("Vaste klant");
  const ref = /EG-\d+/.exec((await heading(page).textContent())!)![0];

  // Görünüm ve süzgeç adreste kalır; talepten geri dönünce aynı gün açılır.
  const url = `/admin/calendar?date=${addDays(today(), 10)}&view=agenda&kind=confirmed`;
  await page.goto(url);
  await page.getByRole("button", { name: new RegExp(ref) }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Rit openen" }).click();
  await expect(heading(page)).toHaveText(`Rit ${ref}`);
  await page.goBack();
  await expect(page).toHaveURL(url);
  // Onaylı işin üstüne blok konmaz.
  await page.getByRole("button", { name: "Tijd blokkeren" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reden").fill("Onderhoud");
  await dialog.getByRole("button", { name: "Tijd blokkeren" }).click();
  await expect(dialog.getByText("1 rit staat nog gepland")).toBeVisible();
  // 409 yanıtını tarayıcı da konsola yazar.
  expect(errors.filter((text) => !text.includes("409"))).toEqual([]);
});

test("müsaitlik: hafta, istisna ve müşteri ayarı kaydedilir", async ({ page }) => {
  // Öteki akışların 8–10 gün sonraki yolculukları bu güne denk gelmez.
  const weekday = new Intl.DateTimeFormat("nl-NL", { weekday: "long", timeZone: "UTC" }).format(new Date(`${addDays(today(), 6)}T12:00:00Z`));
  await page.goto("/admin/settings/availability");
  await page.getByRole("button", { name: new RegExp(`^Wijzigen ?: ${weekday}`) }).click();
  await page.getByRole("switch", { name: new RegExp(`Open op ${weekday}`) }).click();
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: weekday })).toContainText("Gesloten");
  await page.getByRole("link", { name: "Uitzonderingen" }).click();
  await page.getByRole("button", { name: "Uitzondering toevoegen" }).click();
  const date = addDays(today(), 60);
  await page.getByLabel("Eerste dag").fill(date);
  await page.getByLabel("Laatste dag").fill(date);
  await page.getByRole("dialog").getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByRole("row", { name: new RegExp(date.split("-").reverse().join("-")) })).toContainText("Gesloten");
  await page.getByRole("link", { name: "Klantinstellingen" }).click();
  await page.getByLabel("Buffer tussen ritten").fill("999");
  await expect(page.getByText("Vul een heel getal van 0 tot 240 in")).toBeVisible();
});

for (const [locale, theme] of [["nl", "light"], ["en", "dark"], ["tr", "light"], ["nl", "dark"]] as const) {
  test(`talep ve takvim ekranları ${locale} ${theme}: erişilebilirlik ve taşma`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await prefer(page, locale, theme);
    await page.goto("/admin/requests?tab=all");
    const ride = (await page.locator('table a[href^="/admin/requests/"]').first().getAttribute("href"))!;
    const settings = "/admin/settings/availability";
    const problems: unknown[] = [];
    for (const path of ["/admin", "/admin/more", "/admin/requests", "/admin/requests?tab=all", ride, "/admin/requests/new", "/admin/calendar", "/admin/calendar?view=day", "/admin/calendar?view=month", settings, `${settings}/exceptions`, `${settings}/resources`, `${settings}/customers`]) {
      await page.goto(path);
      problems.push(...(await inspect(page, [320, 390, 768, 1440])).map((problem) => ({ path, problem })));
    }
    expect.soft(problems).toEqual([]);
    expect(errors).toEqual([]);
  });
}
