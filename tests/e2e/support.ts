import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { addDays, today } from "@/domain/local-time";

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

/** Verilen genişliklerde yatay taşma ve küçük dokunma alanı, 390 ve 1440'ta ayrıca axe denetimi. */
export async function inspect(page: Page, widths: number[]) {
  const problems: unknown[] = [];
  // Yükleme iskeleti değil, gerçek sayfa ölçülür.
  await page.locator("h1").first().waitFor({ state: "visible" });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    // Boyut değişiminden hemen sonra eski yerleşim ölçülebilir; yerleşince de süren taşma gerçektir.
    await page.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth, undefined, { timeout: 1_000 }).catch(() => undefined);
    const found = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const name = (node: Element) => `${node.tagName} ${node.getAttribute("aria-label") ?? node.textContent?.slice(0, 40)}`;
      const overflow = document.documentElement.scrollWidth > limit ? [...document.querySelectorAll("main *, header *, footer *")].filter((node) => node.getBoundingClientRect().right > limit + 1).slice(0, 5).map(name) : [];
      const small = [...document.querySelectorAll("button, a, [role=combobox]")]
        .filter((node) => !node.closest(".eg-calendar") && !node.classList.contains("sr-only"))
        .filter((node) => {
          const { width: w, height: h } = node.getBoundingClientRect();
          return w > 0 && (h < 43.5 || (w < 43.5 && !node.closest("nav, [role=grid]")));
        })
        .map(name);
      return { overflow, small, scroll: document.documentElement.scrollWidth - limit };
    });
    if (found.scroll > 0 || found.small.length) problems.push({ width, ...found });
    if (width === 390 || width === 1440) {
      const { violations } = await new AxeBuilder({ page }).analyze();
      problems.push(...violations.map((item) => ({ width, axe: item.id, nodes: item.nodes.slice(0, 4).map((node) => `${node.target.join(" ")} :: ${node.any[0]?.message ?? node.failureSummary}`) })));
    }
  }
  return problems;
}

/** Mailpit'te alıcıya giden son iletideki bağlantı. */
export async function mailLink(page: Page, to: string): Promise<string> {
  const api = "http://127.0.0.1:47825/api/v1";
  for (let i = 0; i < 60; i++) {
    const { messages } = (await (await page.request.get(`${api}/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages: { ID: string }[] };
    if (messages[0]) {
      const { Text } = (await (await page.request.get(`${api}/message/${messages[0].ID}`)).json()) as { Text: string };
      return Text.match(/https?:\S+/)![0];
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`${to} için ileti gelmedi`);
}

export const consent = (page: Page) => page.context().addCookies([{ name: "easygo_consent", value: "p0s0", domain: "127.0.0.1", path: "/" }]);

export async function choose(page: Page, label: string, query: string, option: RegExp, scope = page.locator("main")) {
  await scope.getByRole("combobox", { name: label }).fill(query);
  await page.getByRole("option", { name: option }).click();
}

export async function pickDate(page: Page, scope = page.locator("main"), days = 7) {
  const date = addDays(today(), days);
  await scope.getByRole("button", { name: /^Datum/ }).click();
  // Ay değiştiyse ileri gidilir.
  if (date.slice(0, 7) !== today().slice(0, 7)) await scope.getByRole("button", { name: "Volgende maand" }).click();
  await scope.getByRole("gridcell").locator("button:not([disabled])").getByText(String(Number(date.slice(8))), { exact: true }).click();
  return date;
}
export async function pickMoment(page: Page, scope = page.locator("main"), time = "14:00", days = 7) {
  await pickDate(page, scope, days);
  await scope.getByRole("radio", { name: time }).locator("xpath=..").click();
}

export const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** Müşterinin talebi, panel oturumu olmayan ayrı bir tarayıcıdan gelir. */
export async function customer(page: Page, email: string, time: string, days: number, payment: "online" | "pin" = "online") {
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
  await guest.getByText(payment === "online" ? "Online na bevestiging" : "In de taxi betalen").click();
  if (payment === "pin") await guest.getByText("Pin", { exact: true }).click();
  await guest.getByRole("button", { name: "Verder naar controleren" }).click();
  await guest.getByRole("checkbox", { name: /akkoord/ }).check();
  await guest.getByRole("button", { name: "Rit aanvragen" }).click();
  // Yük altında veritabanı kaydı birkaç saniye sürebilir; bekleme penceresi bu sırada açık kalır.
  await expect(heading(guest)).toHaveText("We hebben uw aanvraag ontvangen", { timeout: 20_000 });
  const ref = /EG-\d+/.exec((await guest.locator("main").textContent())!)![0];
  return { guest, ref, link: guest.url().replace("/reserveren/ontvangen", "/aanvraag") };
}
export const openRequest = async (page: Page, ref: string) => {
  await page.goto("/admin/requests");
  await page.getByRole("row", { name: new RegExp(ref) }).getByRole("link").click();
  await expect(heading(page)).toHaveText(new RegExp(ref));
};
