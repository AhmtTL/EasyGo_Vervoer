import { expect, test } from "@playwright/test";
import { ownerState } from "../../playwright.config";
import { totp } from "../fixtures";
import { collectErrors, inspect, mailLink } from "./support";

test("ilk Owner e-postadaki davetle panele ulaşır; iki adımlı giriş isteğe bağlı açılır ve kapanır", async ({ page }) => {
  const errors = collectErrors(page);
  const problems: unknown[] = [];
  await page.goto("/admin/customers");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inloggen als beheerder");
  problems.push(...(await inspect(page, [320, 390, 1440])));

  await page.goto(await mailLink(page, `owner-${process.env.E2E_RUN}@example.test`));
  await page.getByLabel("Naam").fill("Beheerder 1");
  await page.getByRole("button", { name: "Uitnodiging accepteren" }).click();
  await expect(page).toHaveURL(/\/admin\/customers$/);
  await page.goto("/admin/settings/security");
  const twoStep = page.getByRole("switch", { name: /Inloggen in twee stappen/ });
  await expect(twoStep).not.toBeChecked();
  await twoStep.click();
  await expect(page).toHaveURL(/\/admin\/setup$/);
  await page.getByRole("button", { name: "Instellen", exact: true }).click();
  const secret = await page.locator("code").first().textContent();
  const backup = await page.locator("li code").first().textContent();
  problems.push(...(await inspect(page, [320, 390, 1440])));
  await page.getByLabel("Code van 6 cijfers").fill(totp(secret!));
  await page.getByRole("button", { name: "Controleren en aanzetten" }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(twoStep).toBeChecked();
  await twoStep.click();
  await page.getByLabel("Code uit de app of herstelcode").fill(backup!);
  await page.getByRole("dialog").getByRole("button", { name: "Uitzetten" }).click();
  await expect(twoStep).not.toBeChecked();
  expect.soft(problems).toEqual([]);
  expect(errors).toEqual([]);
  await page.context().storageState({ path: ownerState });
});
