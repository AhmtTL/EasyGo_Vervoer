import { expect, test, type Page } from "@playwright/test";
import { createDb } from "@/server/db";
import { databaseUrl } from "../integration/support.ts";
import { collectErrors, customer, heading, inspect, locales, mailLink, openRequest, prefer, themes } from "./support";

const address = (name: string) => `${name}-${process.env.E2E_RUN}@example.test`;
const widths = [320, 390, 768, 1440];
const confirm = async (page: Page, ref: string) => {
  await openRequest(page, ref);
  await page.getByRole("button", { name: "Rit bevestigen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Rit bevestigen" }).click();
  await expect(heading(page)).toHaveText(`Rit ${ref}`, { timeout: 20_000 });
};
async function pay(guest: Page, email: string) {
  let link = "";
  await expect(async () => expect((link = await mailLink(guest, email))).toContain("/betalen#")).toPass({ timeout: 20_000 });
  await guest.goto(link);
  await guest.getByRole("button", { name: "Verder naar betalen" }).click();
  await guest.getByRole("button", { name: "Betaald", exact: true }).click();
  await expect(heading(guest)).toHaveText("Uw betaling is ontvangen");
}
/** Ücretsiz süreyi geçmişe alır. Dondurulmuş kaydı yalnız test veritabanında, bu oturumda değiştirir. */
async function makeLate(ref: string) {
  const db = createDb(databaseUrl("e2e_easygo"));
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.$executeRaw`UPDATE quote_rides SET free_until = now() - interval '5 minutes' WHERE id IN (SELECT r.accepted_quote_ride_id FROM rides r JOIN bookings b ON b.id = r.booking_id WHERE b.ref = ${ref})`;
  });
  await db.$disconnect();
}

test("Flow 03: müşteri zamanında iptal eder ve parasının tamamını geri alır", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const email = address("iptal");
  const { guest, ref, link } = await customer(page, email, "14:00", 14);
  await confirm(page, ref);
  await pay(guest, email);
  await guest.goto("/");
  await guest.goto(link);
  await guest.getByRole("link", { name: "Rit annuleren" }).first().click();
  await expect(heading(guest)).toHaveText("Rit annuleren");
  await expect(guest.getByText(/U krijgt €\s[\d,]+ terug/)).toBeVisible();
  expect(await inspect(guest, widths)).toEqual([]);
  await guest.getByRole("button", { name: "Rit annuleren" }).click();
  await expect(heading(guest)).toHaveText("Uw rit is geannuleerd");
  expect(await inspect(guest, widths)).toEqual([]);
  await expect(async () => {
    await page.goto("/admin/payments/refunds");
    await expect(page.getByRole("row", { name: new RegExp(ref) })).toContainText(/terugbetaald/i, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  expect(await inspect(page, widths)).toEqual([]);
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link").click();
  await expect(heading(page)).toHaveText(`Terugbetaling ${ref}`);
  expect(await inspect(page, widths)).toEqual([]);
  await guest.goto("/");
  await guest.goto(link);
  await expect(guest.getByRole("button", { name: /^Correctie/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Flow 05 ve 06: geç iptalde yönetici kanıtla karar verir, müşteri itiraz eder", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  const email = address("gec");
  const { guest, ref, link } = await customer(page, email, "14:00", 15);
  await confirm(page, ref);
  await pay(guest, email);
  await makeLate(ref);
  await guest.goto(link.replace("/aanvraag", "/aanvraag/annuleren"));
  await expect(guest.getByText(/^U betaalt maximaal €/)).toBeVisible();
  expect(await inspect(guest, widths)).toEqual([]);
  await guest.getByRole("button", { name: "Toch annuleren" }).click();
  await expect(heading(guest)).toHaveText("Uw rit is geannuleerd");

  await page.goto("/admin/payments/cancellations");
  expect(await inspect(page, widths)).toEqual([]);
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link").click();
  await expect(heading(page)).toHaveText(`Annulering ${ref}`);
  await expect(page.getByText("Er is geen schade aangetoond")).toBeVisible();
  await page.getByRole("button", { name: "Bewijs toevoegen" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "bon.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 bewijs") });
  await page.getByLabel("Totale netto schade").fill("4,00");
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("bon.pdf")).toBeVisible();
  await page.getByLabel("Inhouden").fill("4,01");
  await expect(page.getByText("Dit bedrag is te hoog")).toBeVisible();
  await page.getByLabel("Inhouden").fill("4,00");
  await page.getByLabel("Uitleg voor de klant").fill("De brandstof was al gekocht.");
  expect(await inspect(page, widths)).toEqual([]);
  await page.getByRole("button", { name: "Besluit versturen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Besluit versturen" }).click();
  // İade birkaç saniyede tamamlanabilir; bekleme uyarısı değil, kalıcı sonuç denetlenir.
  await expect(page.getByRole("heading", { name: "Stand van zaken" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("De brandstof was al gekocht.")).toBeVisible();

  await guest.goto("/");
  await guest.goto(link);
  await expect(heading(guest)).toHaveText("Onze beslissing over uw annulering");
  expect(await inspect(guest, widths)).toEqual([]);
  await guest.getByRole("link", { name: "Bezwaar maken" }).click();
  await guest.getByLabel("Waarom bent u het niet eens?").fill("Ik belde eerder.");
  expect(await inspect(guest, widths)).toEqual([]);
  await guest.getByRole("button", { name: "Bezwaar versturen" }).click();
  await expect(heading(guest)).toHaveText("We hebben uw bezwaar ontvangen");

  await page.reload();
  await page.getByLabel("Kosten na het bezwaar").fill("0,00");
  await page.getByLabel("Uitleg voor de klant").fill("U heeft gelijk.");
  await page.getByRole("button", { name: "Antwoord versturen" }).click();
  await expect(page.getByText("Het antwoord wordt gemaild")).toBeVisible();
  await guest.goto("/");
  await guest.goto(link);
  await expect(guest.getByText("Uw bezwaar is toegekend")).toBeVisible();
  expect(errors).toEqual([]);
});

test("yönetici anlaşılan yeni saati kaydeder ve yolculuğu işletme adına iptal eder", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const { guest, ref, link } = await customer(page, address("saat"), "10:00", 16);
  await confirm(page, ref);
  await page.getByRole("button", { name: "Andere tijd" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Ophaaltijd").fill("11:30");
  await dialog.getByRole("button", { name: "Andere tijd" }).click();
  await expect(dialog.getByText("Spreek de nieuwe tijd eerst met de klant af")).toBeVisible();
  await dialog.getByRole("checkbox", { name: /akkoord/ }).check();
  await dialog.getByRole("button", { name: "Andere tijd" }).click();
  await expect(page.getByText("De nieuwe tijd is opgeslagen")).toBeVisible();
  await guest.goto("/");
  await guest.goto(link);
  await expect(guest.getByText(/11[.:]30/).first()).toBeVisible();

  await page.getByRole("button", { name: "Rit annuleren" }).click();
  await dialog.getByText("Wij", { exact: true }).click();
  await dialog.getByLabel("Reden").fill("Auto defect");
  await dialog.getByRole("button", { name: "Rit annuleren" }).click();
  await expect(page.getByText("De rit is geannuleerd")).toBeVisible();
  await guest.reload();
  await expect(heading(guest)).toHaveText("Uw rit is geannuleerd");
  await expect(guest.getByText(/Wij konden deze rit niet rijden/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("iptal ve iade ekranları üç dilde ve iki temada sığar", async ({ page }) => {
  test.setTimeout(120_000);
  for (const locale of locales) {
    await prefer(page, locale, themes[locales.indexOf(locale) % 2]!);
    for (const path of ["/admin/payments/refunds", "/admin/payments/cancellations"]) {
      await page.goto(path);
      expect(await inspect(page, [320, 768, 1440]), `${locale} ${path}`).toEqual([]);
    }
  }
});
