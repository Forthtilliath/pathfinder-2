import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const step = (page: Page, name: string) => page.getByRole("navigation", { name: "Étapes de création" }).getByRole("button", { name });
const sheet = (page: Page) => page.getByRole("complementary", { name: "Feuille de personnage" });
const picker = (page: Page, title: string) => page.locator(".picker", { has: page.getByRole("heading", { name: title }) });

test("a fighter takes the archetype of the wizard, then its spells", async ({ page }) => {
  await page.goto("/creer-un-personnage/");
  await step(page, "Classe").click();
  await page.getByLabel("Filtrer : Classe").fill("guerrier");
  await page.locator(".pick-main").filter({ hasText: /^Guerrier/ }).click();
  await expect(step(page, "Sorts")).toHaveCount(0);
  await page.getByRole("region", { name: "Niveau et expérience" }).getByLabel("Niveau", { exact: true }).selectOption("4");

  await step(page, "Niveaux").click();
  await page.getByLabel("Montrer aussi les dons d'archétype, dont le multiclassage").check();
  await page.getByLabel("Filtrer : Don de classe").fill("devouement : ");
  await expect(picker(page, "Don de classe").locator(".pick-main").filter({ hasText: /^Dévouement : Guerrier/ })).toHaveCount(0);
  await page.getByLabel("Filtrer : Don de classe").fill("devouement : magicien");
  await picker(page, "Don de classe").locator(".pick-main").first().click();

  const archetype = page.getByRole("region", { name: "Archétype Magicien" });
  await expect(archetype.getByText("Ce dévouement demande Intelligence +2")).toBeVisible();
  await expect(page.getByText(/^Niveau 2, il reste : .*archétype magicien \(école arcanique\)/)).toBeVisible();
  await archetype.locator(".pick-main").first().click();
  await expect(page.getByText(/archétype magicien \(/)).toHaveCount(0);

  // The feats of an archetype already open show up without the box.
  await page.getByRole("group", { name: "Niveau à compléter" }).getByRole("button", { name: /^4/ }).click();
  await page.getByLabel("Filtrer : Don de classe").fill("incantation basique du magicien");
  await picker(page, "Don de classe").locator(".pick-main").first().click();

  await step(page, "Sorts").click();
  const spells = page.getByRole("region", { name: "Sorts de l'archétype magicien" });
  await spells.getByLabel("Filtrer : Tours de magie (magicien)").fill("bouclier");
  await spells.locator(".pick-main").filter({ hasText: /^Bouclier/ }).first().click();
  await picker(page, "Sorts de rang 1 (magicien)").locator(".pick-main").first().click();
  await expect(sheet(page).getByText("Sorts préparés (magicien)")).toBeVisible();
  await expect(sheet(page).getByText(/^Archétype : Magicien/)).toBeVisible();

  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations).toEqual([]);
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.goto("/mes-personnages/");
  await expect(page.getByText("Guerrier, archétype magicien · niveau 4")).toBeVisible();
});
