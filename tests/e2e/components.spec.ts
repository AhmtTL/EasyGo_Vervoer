import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { collectErrors, locales, prefer, themes } from "./support";

const widths = [320, 375, 390, 768, 1024, 1280, 1440, 1920];

for (const theme of themes) {
  for (const locale of locales) {
    test(`katalog ${locale} ${theme}: erişilebilirlik, taşma ve dokunma alanı`, async ({ page }) => {
      const errors = collectErrors(page);
      await prefer(page, locale, theme);
      await page.goto("/design-system");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

      const problems: unknown[] = [];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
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
      expect.soft(problems).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("tema anında değişir ve yenilemeden sonra korunur", async ({ page }) => {
  await page.goto("/design-system");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).not.toBe(light);
  await page.getByRole("main").getByText("Licht", { exact: true }).click();
  await expect.poll(background).toBe(light);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("dil değişince form girişi ve adres korunur", async ({ page }) => {
  await page.goto("/design-system");
  const name = page.locator('input[autocomplete="name"]').first();
  await name.fill("Ayşe Örnek");
  await page.getByRole("button", { name: /Taal: Nederlands/ }).click();
  await page.getByRole("menuitemradio", { name: "Türkçe" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(name).toHaveValue("Ayşe Örnek");
  await expect(page).toHaveURL(/\/design-system$/);
});

test("form sekme sırası belge sırasıdır ve odak görünür", async ({ page }) => {
  await page.goto("/design-system");
  await page.keyboard.press("Tab");
  await expect(page.locator('a[href="#inhoud"]')).toBeFocused();
  const form = page.locator("#formulieren");
  await form.locator("input").first().focus();
  const order: number[] = [];
  for (let step = 0; step < 14; step++) {
    const read = () => page.evaluate(() => {
      const active = document.activeElement as HTMLElement;
      const all = [...document.querySelectorAll("#formulieren input, #formulieren button, #formulieren textarea")];
      let node: HTMLElement | null = active;
      let visible = false;
      for (let depth = 0; node && depth < 4; depth++, node = node.parentElement) {
        const style = getComputedStyle(node);
        visible ||= (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2) || /0px 0px 0px [2-9]px/.test(style.boxShadow);
      }
      return { index: all.indexOf(active), visible, tag: active.outerHTML.slice(0, 120) };
    });
    // Çerçeve bir sonraki çizimde uygulanır.
    await expect.poll(async () => (await read()).visible, { message: (await read()).tag }).toBe(true);
    order.push((await read()).index);
    await page.keyboard.press("Tab");
  }
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(new Set(order).size).toBe(order.length);
});

for (const width of [390, 1440]) {
  test(`iletişim kutusu odağı tutar ve geri verir (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/design-system");
    const opener = page.locator("#meldingen").getByRole("button", { name: "Terugrit annuleren" });
    await opener.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (let step = 0; step < 4; step++) {
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Tab");
    }
    const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
    expect(violations.map((item) => item.id)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
}

test("mobil menü açılır, Escape ile kapanır", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design-system");
  const opener = page.getByRole("button", { name: "Menu openen" });
  await opener.click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Diensten" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("adres klavyeyle seçilir; bulunamadı ve arıza yolları açıktır", async ({ page }) => {
  await page.goto("/design-system");
  const input = page.locator("#adressen").getByRole("combobox").first();
  const listbox = page.locator("#adressen").getByRole("listbox").first();
  await input.fill("Sta");
  await expect(listbox.getByRole("option").first()).toBeVisible();
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toHaveValue("Stationsplein, Baarn");
  await expect(listbox).toBeHidden();
  await input.fill("zzzz");
  await expect(page.locator("#adressen").getByRole("button", { name: /offerte/i })).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.fill("hata");
  await expect(page.locator("#adressen").getByRole("alert").filter({ hasText: "Adressen zoeken lukt nu niet" })).toBeVisible();
  await expect(input).toHaveValue("hata");
});

test("durak taşınır, silinir ve geri alınır", async ({ page }) => {
  await page.goto("/design-system");
  const names = () => page.locator("#adressen li p:nth-child(2)").allTextContents();
  await page.getByRole("button", { name: "Soest omlaag" }).click();
  expect(await names()).toEqual(["Hilversum", "Soest", "Hilversum"]);
  await page.locator("#adressen li").first().getByRole("button").nth(2).click();
  expect(await names()).toEqual(["Soest", "Hilversum"]);
  await page.getByRole("button", { name: "Ongedaan maken" }).click();
  expect(await names()).toEqual(["Hilversum", "Soest", "Hilversum"]);
});

test("tarih seçici klavyeyle çalışır ve geçmişi açmaz", async ({ page }) => {
  await page.goto("/design-system");
  const grid = page.locator("#datum").getByRole("grid");
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  await grid.locator('button[tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  expect(await focused()).toContain("21 januari 2027");
  await page.keyboard.press("PageDown");
  expect(await focused()).toContain("21 februari 2027");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("PageUp");
  expect(await focused()).toContain("15 januari 2027");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(grid.locator('[aria-selected="true"]')).toHaveText("17");
});

test("yaz ve kış saati geçişi açıklanır", async ({ page }) => {
  await page.goto("/design-system");
  const section = page.locator("#datum");
  await expect(section.getByText(/28-03-2027.*03:00/)).toBeVisible();
  await expect(page.getByTestId("instant")).toBeEmpty();
  await section.getByText("Tweede keer 02:30").click();
  await expect(page.getByTestId("instant")).toHaveText("2027-10-31T01:30:00Z");
});

test("takvim Amsterdam saatini gösterir ve dört görünüm açılır", async ({ page }) => {
  await page.goto("/design-system");
  const calendar = page.locator("#agenda");
  await expect(calendar.getByRole("heading", { name: "11–17 jan 2027" })).toBeVisible();
  await expect(calendar.locator(".fc-event", { hasText: "14:00 · EG-1047" })).toBeVisible();
  await calendar.getByText("Maand", { exact: true }).click();
  await expect(calendar.locator(".fc-dayGridMonth-view")).toBeVisible();
  await calendar.locator(".fc-more-link").first().click();
  await expect(calendar.locator(".fc-timeGridDay-view")).toBeVisible();
  await expect(calendar.getByRole("heading", { name: "vr 15 jan 2027" })).toBeVisible();
  await calendar.locator(".fc-event", { hasText: "EG-1042" }).click();
  await expect(page.getByRole("dialog")).toContainText("EG-1042");
  await page.keyboard.press("Escape");
  await calendar.getByText("Agenda", { exact: true }).last().click();
  await expect(calendar.getByText(/14:00–15:30 · EG-1047/)).toBeVisible();
});

test("dar ekranda hafta görünümü liste olur", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design-system");
  await expect(page.locator("#agenda .eg-calendar")).toBeHidden();
  await expect(page.locator("#agenda").getByText(/14:00–15:30 · EG-1047/)).toBeVisible();
});

test("bulunamayan sayfa anlaşılır durum gösterir", async ({ page }) => {
  await prefer(page, "en", "dark");
  const response = await page.goto("/bestaat-niet");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "This page does not exist" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "EasyGo Vervoer" })).toBeVisible();
});
