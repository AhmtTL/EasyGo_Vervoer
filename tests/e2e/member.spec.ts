import { expect, test, type Browser, type Page } from "@playwright/test";
import { choose, collectErrors, consent, customer, heading, inspect, locales, mailLink, openRequest, pickMoment, prefer, themes } from "./support";

const address = (name: string) => `${name}-${process.env.E2E_RUN}@example.test`;
const widths = [320, 390, 768, 1440];

/** Panel oturumu olmayan yeni tarayıcı. */
async function visitor(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: "http://127.0.0.1:47302" });
  const page = await context.newPage();
  await consent(page);
  return page;
}
async function register(page: Page, name: string, email: string, check = false) {
  await page.goto("/account");
  if (check) expect(await inspect(page, widths)).toEqual([]);
  await page.getByLabel("Naam").fill(name);
  await page.getByLabel("E-mailadres").fill(email);
  await page.getByRole("button", { name: "Account maken" }).click();
  await expect(page.getByText(email)).toBeVisible();
  let link = "";
  await expect(async () => expect((link = await mailLink(page, email))).toContain("/account/bevestigen#")).toPass({ timeout: 20_000 });
  await page.goto(link);
  await page.getByRole("button", { name: "Account openen" }).click();
  await expect(page).toHaveURL(/\/mijn$/, { timeout: 20_000 });
}

test("Flow 07: müşteri hesap açar, bilgileri hazır gelir, yalnız kendi yolculuğunu ve belgesini yönetir", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  const email = address("uye");
  // Hesapsız verilmiş talep kendiliğinden bağlanmaz.
  const { guest, ref } = await customer(page, email, "14:00", 17);
  await guest.goto("/mijn");
  await expect(heading(guest)).toHaveText("Mijn ritten");
  await expect(guest).toHaveURL(/\/inloggen\/uitgelogd$/);
  expect(await inspect(guest, [390, 1440])).toEqual([]);
  await register(guest, "Sara de Vries", email, true);
  await expect(guest.getByText("We vonden 1 aanvraag zonder account")).toBeVisible();
  await expect(guest.getByText(ref)).toHaveCount(0);
  await guest.getByRole("button", { name: "Aan mijn account toevoegen" }).click();
  await expect(guest.getByRole("link", { name: new RegExp(ref) })).toBeVisible();

  await openRequest(page, ref);
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(heading(page)).toHaveText(`Rit ${ref}`, { timeout: 20_000 });
  await guest.goto("/mijn");
  await expect(guest.getByRole("heading", { name: "Uw volgende rit" })).toBeVisible();
  await guest.getByRole("link", { name: "Nu betalen" }).first().click();
  await guest.getByRole("button", { name: "Verder naar betalen" }).click();
  await guest.getByRole("button", { name: "Betaald", exact: true }).click();
  await expect(heading(guest)).toHaveText("Uw betaling is ontvangen");

  await guest.goto("/mijn/documenten");
  await expect(async () => {
    const download = guest.waitForEvent("download", { timeout: 2_000 });
    await guest.getByRole("button", { name: /^Factuur .* downloaden/ }).filter({ visible: true }).click();
    expect((await download).suggestedFilename()).toMatch(/^\d{4}-\d{4}\.pdf$/);
  }).toPass({ timeout: 20_000 });
  await guest.goto("/mijn/ritten");
  await guest.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(guest.getByText(`Referentie ${ref}`)).toBeVisible();
  const own = guest.url();
  expect(await inspect(guest, widths)).toEqual([]);
  await expect(async () => {
    await guest.goto("/mijn/meldingen");
    await expect(guest.getByText(`We hebben uw betaling voor ${ref} ontvangen`)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });

  // Form, hesaptaki bilgilerle açılır.
  await guest.goto("/reserveren");
  await choose(guest, "Ophaallocatie", "station b", /Station Baarn/);
  await choose(guest, "Bestemming", "utrecht c", /Utrecht Centraal/);
  await pickMoment(guest, undefined, "14:00", 18);
  await guest.getByRole("button", { name: "Bereken ritprijs" }).click();
  await guest.getByRole("button", { name: "Verder met aanvraag" }).click();
  await expect(guest.getByLabel("Naam")).toHaveValue("Sara de Vries");
  await expect(guest.getByLabel("E-mailadres")).toHaveValue(email);

  // Başka müşteri aynı adresi açınca kayıt yokmuş gibi görünür.
  const other = await visitor(browser);
  await register(other, "Tom Visser", address("ander"));
  await other.goto(own);
  await expect(heading(other)).toHaveText("Deze pagina bestaat niet");
  await expect(other.getByText(ref)).toHaveCount(0);
  await other.goto("/mijn/agenda?weergave=agenda");
  await expect(other.getByText(/Utrecht Centraal/)).toHaveCount(0);

  // Yönetici müşteri paneline giremez.
  await page.goto("/mijn");
  await expect(page).toHaveURL(/\/inloggen\/geen-toegang$/);
  expect(errors).toEqual([]);

  await other.goto("/mijn/profiel?tab=privacy");
  await other.getByRole("button", { name: "Account verwijderen" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Account verwijderen" }).click();
  await expect(heading(other)).toHaveText("Uw account is verwijderd");
});

test("müşteri paneli: üç dil, iki tema, genişlikler ve erişilebilirlik", async ({ page }) => {
  test.setTimeout(360_000);
  const email = address("panel");
  const { guest, ref } = await customer(page, email, "14:00", 19);
  const errors = collectErrors(guest);
  await register(guest, "Sara de Vries", email);
  await guest.getByRole("button", { name: "Aan mijn account toevoegen" }).click();
  await expect(guest.getByRole("link", { name: new RegExp(ref) })).toBeVisible();
  const problems: unknown[] = [];
  const paths = ["/mijn", "/mijn/ritten?tab=aanvragen", "/mijn/agenda", "/mijn/agenda?weergave=week", "/mijn/agenda?weergave=day", "/mijn/documenten", "/mijn/meldingen", "/mijn/profiel", "/mijn/profiel?tab=voorkeuren", "/mijn/profiel?tab=meldingen", "/mijn/profiel?tab=privacy", "/mijn/profiel/hulp", "/mijn/profiel/telefoon", "/mijn/profiel/telefoon/iphone", "/mijn/profiel/meldingen"];
  for (const path of paths) {
    await guest.goto(path);
    for (const problem of await inspect(guest, widths)) problems.push({ path, problem });
  }
  // Uzun dil ve koyu tema dar ekranda yeniden ölçülür.
  for (const locale of locales) {
    for (const theme of themes) {
      await prefer(guest, locale, theme);
      for (const path of ["/mijn", "/mijn/agenda", "/mijn/profiel", "/mijn/profiel?tab=privacy"]) {
        await guest.goto(path);
        for (const problem of await inspect(guest, [390])) problems.push({ path, locale, theme, problem });
      }
    }
  }
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});

test("Flow 10, AC-19, EC-19: dil, tema ve çevrimdışı durum formu korur; kişisel sayfa çevrimdışı görünmez", async ({ browser }) => {
  test.setTimeout(180_000);
  const guest = await visitor(browser);
  const email = address("telefoon");
  await register(guest, "Lotte Smit", email);

  // Kurulum kendiliğinden sorulmaz; yönergeler her tarayıcıda açılır.
  await guest.goto("/mijn/profiel/telefoon/android");
  await expect(guest.getByText("Kies Toevoegen aan startscherm")).toBeVisible();
  await guest.goto("/mijn/profiel/meldingen");
  await expect(heading(guest)).toHaveText("Meldingen staan uit");
  const manifest = (await (await guest.request.get("/manifest.webmanifest")).json()) as { start_url: string; icons: { src: string }[] };
  expect(manifest.start_url).toBe("/mijn");
  for (const { src } of manifest.icons) expect((await guest.request.get(src)).status()).toBe(200);

  await guest.goto("/mijn/profiel");
  await guest.getByLabel("Naam").fill("Lotte Jansen-Smit");
  await guest.setViewportSize({ width: 1440, height: 900 });
  await guest.context().setOffline(true);
  await expect(guest.getByText("U bent offline")).toBeVisible();
  await expect(guest.getByLabel("Naam")).toHaveValue("Lotte Jansen-Smit");
  await guest.context().setOffline(false);
  await expect(guest.getByText("U heeft weer internet")).toBeVisible();
  await expect(guest.getByLabel("Naam")).toHaveValue("Lotte Jansen-Smit");

  // Seçim hesaba yazılır ve yenilemede kalır.
  await guest.goto("/mijn/profiel?tab=voorkeuren");
  await guest.getByText("Türkçe", { exact: true }).click();
  await expect(heading(guest)).toHaveText("Profil");
  await guest.getByRole("radio", { name: "Gece" }).locator("xpath=..").click();
  await expect(guest.locator("html")).toHaveAttribute("data-theme", "dark");
  await guest.reload();
  await expect(guest.locator("html")).toHaveAttribute("lang", "tr");
  await expect(guest.locator("html")).toHaveAttribute("data-theme", "dark");

  // Çalışan sayfayı denetlemeye başlayınca çevrimdışı gezinti yalnız açıklama gösterir.
  await guest.evaluate(async () => void (await navigator.serviceWorker.ready));
  await expect.poll(() => guest.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await guest.context().setOffline(true);
  await guest.goto("/mijn/ritten").catch(() => undefined);
  await expect(heading(guest)).toHaveText("Bunu şu an gösteremiyoruz");
  const kept = await guest.evaluate(async () => (await Promise.all((await caches.keys()).map(async (key) => (await (await caches.open(key)).keys()).map(({ url }) => new URL(url).pathname)))).flat());
  expect(kept.filter((path) => !path.startsWith("/_next/static/") && path !== "/brand/easygo-logo.png")).toEqual([]);
  await guest.context().setOffline(false);
  await expect(guest).toHaveURL(/\/mijn\/ritten$/);
  await expect(heading(guest)).toHaveText("Yolculuklarım", { timeout: 20_000 });
});
