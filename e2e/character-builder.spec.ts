import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { devices, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const PATH = "/creer-un-personnage/";
const step = (page: Page, name: string) => page.getByRole("navigation", { name: "Étapes de création" }).getByRole("button", { name });
const choose = (page: Page, name: RegExp) => page.locator(".pick-main").filter({ hasText: name }).first().click();
const row = (page: Page, legend: string | RegExp) => page.getByRole("group", { name: legend });

/** A dwarf cleric, with every step filled in. */
async function createCleric(page: Page) {
  await page.goto(PATH);
  await page.getByLabel("Nom du personnage").fill("Brunhild");
  await page.getByRole("button", { name: /^Suivant/ }).click();

  await choose(page, /^Nain/);
  await page.locator(".picker", { hasText: "Héritage" }).locator(".pick-main").first().click();
  await page.locator(".picker", { hasText: "Don ancestral" }).locator(".pick-main").first().click();

  await step(page, "Historique").click();
  await page.getByLabel("Filtrer : Historique").fill("acolyte");
  await choose(page, /^Acolyte/);

  await step(page, "Classe").click();
  await page.getByLabel("Filtrer : Classe").fill("prêtre");
  await choose(page, /^Prêtre/);
  await choose(page, /cloîtré/i);
  await page.getByLabel("Divinité").selectOption("sarenrae");

  await step(page, "Attributs").click();
  await row(page, "Prime libre").first().getByRole("button", { name: "Force" }).click();
  await row(page, "Prime au choix").getByRole("button", { name: "Sagesse" }).click();
  await row(page, "Prime libre").nth(1).getByRole("button", { name: "Constitution" }).click();
  for (const name of ["Force", "Constitution", "Sagesse", "Charisme"]) await row(page, "Quatre attributs différents").getByRole("button", { name }).click();
  await expect(page.getByText("Étape terminée.")).toBeVisible();

  await step(page, "Compétences").click();
  const left = page.locator(".skill-option input:enabled:not(:checked)");
  while (await left.count()) await left.first().check();
  await expect(page.getByText("Étape terminée.")).toBeVisible();

  await step(page, "Sorts").click();
  for (const [title, count] of [["Tours de magie", 5], ["Sorts de rang 1", 2]] as const) {
    const cards = page.locator(".picker", { has: page.getByRole("heading", { name: title }) }).locator(".pick-main");
    for (let i = 0; i < count; i++) await cards.nth(i).click();
  }

  await step(page, "Équipement").click();
  await page.getByLabel("Filtrer : Armes").fill("masse d'armes");
  await choose(page, /^Masse d'armes/);
  await row(page, "Rayon").getByRole("button", { name: "Matériel" }).click();
  await page.getByRole("button", { name: /panoplie d'aventurier/ }).click();

  await step(page, "Dons en plus").click();
  await expect(page.getByText(/Initié du domaine.*donné par/)).toBeVisible();
  await row(page, /Votre MJ/).getByRole("button", { name: "Aucun" }).click();
  await step(page, "Détails").click();
  await page.getByLabel("Langues").fill("Commun, nain");
}

test("a character is created from A to Z, kept after a reload and saved as a PDF", async ({ page }) => {
  await createCleric(page);
  const sheet = page.getByRole("complementary", { name: "Feuille de personnage" });
  // Dwarf 10 + cleric 8 + Con 3; Wisdom: ancestry, background, class and free boosts.
  await expect(sheet.locator(".sheet-stat", { hasText: "Points de vie" }).locator("strong")).toHaveText("21");
  await expect(sheet.locator(".sheet-attributes div", { hasText: "Sag" }).locator("dd")).toHaveText("+4");
  await expect(sheet.locator(".sheet-stat", { hasText: "DD des sorts" }).locator("strong")).toHaveText("17");

  await step(page, "Bilan").click();
  await expect(page.getByText("Votre personnage est complet !")).toBeVisible();
  await expect(page.getByText("Votre personnage est enregistré.")).toBeVisible();
  await expect(step(page, "Bilan")).toContainText("✓");

  await page.reload();
  await expect(sheet.locator(".sheet-name")).toHaveText("Brunhild");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger le PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("brunhild-niveau-1.pdf");
  expect(readFileSync(await download.path()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("spells and extra feats stop at the number allowed", async ({ page }) => {
  await page.goto(PATH);
  await expect(page.getByText(/sera enregistré automatiquement/)).toBeVisible();
  await step(page, "Classe").click();
  await choose(page, /^Animiste/);
  await expect(page.getByText("Personnage enregistré")).toBeVisible();
  await choose(page, /^Liturgiste/);
  await choose(page, /^Avant-garde/);

  await step(page, "Sorts").click();
  const cantrips = page.locator(".picker", { has: page.getByRole("heading", { name: "Tours de magie" }) });
  await cantrips.locator(".pick-main").nth(0).click();
  await cantrips.locator(".pick-main").nth(1).click();
  await expect(cantrips.locator(".picker-count")).toHaveText("2 / 2");
  await expect(cantrips.locator(".pick-main").nth(2)).toBeDisabled();
  await expect(page.getByText(/Déjà donnés par vos choix : Aspersion réveillante/)).toBeVisible();

  await step(page, "Dons en plus").click();
  await expect(page.getByText(/Cercle des esprits, donné par « Liturgiste/)).toBeVisible();
  await row(page, /Votre MJ/).getByRole("button", { name: "1", exact: true }).click();
  const feats = page.locator(".picker", { has: page.getByRole("heading", { name: "Dons à choisir" }) });
  await feats.locator(".pick-main").first().click();
  await expect(feats.locator(".pick-main").nth(1)).toBeDisabled();
  await expect(page.getByText("Étape terminée.")).toBeVisible();

  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("C'est enregistré.")).toBeVisible();
});

test("an unreadable saved character is not opened, with a message", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("pf2-personnage:0123456789abcdef", '{"version":1,"name":42}'));
  await page.goto(`${PATH}?id=0123456789abcdef`);
  await expect(page.getByText(/est illisible/)).toBeVisible();
  await expect(page.getByLabel("Nom du personnage")).toHaveValue("");
});

test("choices keep the keyboard focus on the page", async ({ page }) => {
  await page.goto(PATH);
  await step(page, "Ascendance").click();
  await page.locator(".pick-main").filter({ hasText: /^Elfe/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Changer : Ascendance" })).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`no accessibility violation, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await createCleric(page);
    for (const name of ["Idée", "Ascendance", "Classe", "Attributs", "Compétences", "Sorts", "Équipement", "Dons en plus", "Détails", "Bilan"]) {
      await step(page, name).click();
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${name} ${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
    }
  });
}

test.describe("phone", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("a finished character fits the screen", async ({ page }) => {
    await createCleric(page);
    // A too wide page zooms the phone out: the layout viewport grows with it.
    expect(await page.evaluate(() => window.innerWidth)).toBe(viewport.width);
    await page.getByRole("button", { name: "Voir la feuille" }).click();
    await expect(page.locator(".sheet")).toBeVisible();
    expect(await page.evaluate(() => window.innerWidth)).toBe(viewport.width);
  });

  test("shows the steps or the sheet, without horizontal scrolling", async ({ page }) => {
    await page.goto(PATH);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    await expect(page.getByLabel("Nom du personnage")).toBeVisible();
    await expect(page.locator(".sheet")).toBeHidden();
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Voir la feuille" }).click();
    await expect(page.locator(".sheet")).toBeVisible();
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Revenir aux étapes" }).click();
    await step(page, "Ascendance").click();
    await expect(page.locator(".pick-card").first()).toBeVisible();
    expect(await fits()).toBe(true);
  });
});
