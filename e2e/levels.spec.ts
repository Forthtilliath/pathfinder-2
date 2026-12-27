import AxeBuilder from "@axe-core/playwright";
import { devices, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const step = (page: Page, name: string) => page.getByRole("navigation", { name: "Étapes de création" }).getByRole("button", { name });
const bar = (page: Page) => page.getByRole("region", { name: "Niveau et expérience" });
const sheet = (page: Page) => page.getByRole("complementary", { name: "Feuille de personnage" });

async function createWizard(page: Page) {
  await page.goto("/creer-un-personnage/");
  await page.getByLabel("Nom du personnage").fill("Ezren");
  await step(page, "Classe").click();
  await page.getByLabel("Filtrer : Classe").fill("magicien");
  await page.locator(".pick-main").filter({ hasText: /^Magicien/ }).click();
}

async function gainXp(page: Page, points: string) {
  await bar(page).getByLabel("PX gagnés").fill(points);
  await bar(page).getByRole("button", { name: "Ajouter" }).click();
}

test("experience gives a level, with its choices, kept after a reload", async ({ page }) => {
  await createWizard(page);
  await expect(step(page, "Niveaux")).toHaveCount(0);
  await gainXp(page, "600");
  await expect(bar(page)).toContainText("600 / 1000 PX");
  await expect(bar(page).getByText(/atteint/)).toHaveCount(0);

  await gainXp(page, "450");
  await expect(bar(page).getByText("Niveau 2 atteint !")).toBeVisible();
  await expect(bar(page)).toContainText("50 / 1000 PX");
  await bar(page).getByRole("button", { name: "Choisir les améliorations" }).click();
  await expect(page.getByRole("heading", { name: "Choisissez les améliorations" })).toBeFocused();
  await expect(page.getByText("Niveau 2, il reste : don de classe, don de compétence.")).toBeVisible();
  for (const title of ["Don de classe", "Don de compétence"]) {
    await page.locator(".picker", { has: page.getByRole("heading", { name: title }) }).locator(".pick-main").first().click();
  }
  await expect(page.getByText("Le niveau 2 est complet.")).toBeVisible();

  await page.reload();
  await expect(sheet(page).locator(".sheet-level")).toHaveText("Niveau 2");
  await expect(sheet(page).getByText("niveau 2", { exact: true })).toHaveCount(2);
  await page.goto("/mes-personnages/");
  await expect(page.getByText("Magicien · niveau 2 · 50 PX")).toBeVisible();
});

test("a higher level opens the spell ranks", async ({ page }) => {
  await createWizard(page);
  await bar(page).getByLabel("Niveau", { exact: true }).selectOption("5");
  await expect(bar(page).getByText("Niveau 5 atteint !")).toBeVisible();
  await step(page, "Sorts").click();
  await page.getByRole("group", { name: "Rang des sorts" }).getByRole("button", { name: "3" }).click();
  await page.locator(".picker", { has: page.getByRole("heading", { name: "Sorts de rang 3" }) }).locator(".pick-main").first().click();
  await expect(sheet(page).getByText(/^Rang 3/)).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Télécharger le PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("ezren-niveau-5.pdf");
});

test("a failed loading can be tried again", async ({ page }) => {
  await page.route("**/createur/donnees.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{" }), { times: 1 });
  await page.goto("/creer-un-personnage/");
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByLabel("Nom du personnage")).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`no accessibility violation above level 1, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await createWizard(page);
    await bar(page).getByLabel("Niveau", { exact: true }).selectOption("10");
    for (const name of ["Niveaux", "Sorts", "Équipement"]) {
      await step(page, name).click();
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => `${name} ${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
    }
  });
}

test.describe("phone", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("levels fit the screen", async ({ page }) => {
    await createWizard(page);
    await page.getByRole("button", { name: "Voir la feuille" }).click();
    await bar(page).getByLabel("Niveau", { exact: true }).selectOption("20");
    await bar(page).getByRole("button", { name: "Choisir les améliorations" }).click();
    for (const name of ["Niveaux", "Sorts", "Équipement"]) {
      await step(page, name).click();
      expect(await page.evaluate(() => window.innerWidth), name).toBe(viewport.width);
    }
  });
});