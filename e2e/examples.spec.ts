import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const EXAMPLES = "/exemples-de-personnages/";
const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("an example is read-only: its sheet, its history, its PDF", async ({ page }) => {
  await page.goto(EXAMPLES);
  const list = page.getByRole("list", { name: "Exemples" });
  await expect(list.getByRole("listitem")).toHaveCount(15);
  await list.getByRole("link", { name: "Elorien Veille-Tard" }).click();
  await expect(page).toHaveURL(`${EXAMPLES}magicien/`);

  const main = page.locator("main");
  await expect(main.getByText("Personnage d'exemple, niveau 5")).toBeVisible();
  await expect(main.locator("input, select, textarea")).toHaveCount(0);
  const sheet = main.getByRole("region", { name: "Sa feuille" });
  await expect(sheet.getByText(/^Rang 3/)).toBeVisible();

  const history = main.getByRole("region", { name: "Son évolution, niveau par niveau" });
  await expect(history.getByText("Amélioration de compétence : Arcanes (expert)")).toBeVisible();
  await expect(history.locator("summary", { hasText: /^Niveau 8/ })).toBeHidden();
  await history.locator("summary", { hasText: "Et ensuite ?" }).click();
  await history.locator("summary", { hasText: /^Niveau 8/ }).click();
  await expect(history.getByText("Sorts de rang 4 : 1 à choisir")).toBeVisible();

  const download = page.waitForEvent("download");
  await main.getByRole("button", { name: "Télécharger le PDF" }).click();
  expect((await download).suggestedFilename()).toBe("elorien-veille-tard-niveau-5.pdf");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pf2-personnage")))).toEqual([]);
  await main.getByRole("link", { name: "Tous les exemples" }).click();
  await expect(page).toHaveURL(EXAMPLES);
});

test("an example fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(EXAMPLES);
  expect(await fitsWidth(page)).toBe(true);
  await page.getByRole("link", { name: "Ushka Crocs-de-Braise" }).click();
  await expect(page.getByRole("heading", { name: "Sa feuille" })).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
});

test("a player keeps notes on each level", async ({ page }) => {
  await page.goto("/creer-un-personnage/");
  const steps = page.getByRole("navigation", { name: "Étapes de création" });
  await steps.getByRole("button", { name: "Classe" }).click();
  await page.getByLabel("Filtrer : Classe").fill("magicien");
  await page.locator(".pick-main").filter({ hasText: /^Magicien/ }).click();
  await steps.getByRole("button", { name: "Bilan" }).click();
  const note = page.getByLabel("Ce qui s'est passé au niveau 1");
  await note.fill("A ouvert le mauvais portail.");
  await expect(page).toHaveURL(/\?id=[0-9a-f]{16}$/);
  await page.reload();
  await steps.getByRole("button", { name: "Bilan" }).click();
  await expect(note).toHaveValue("A ouvert le mauvais portail.");
});
