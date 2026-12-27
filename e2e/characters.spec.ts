import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { devices, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const LIST = "/mes-personnages/";
const cards = (page: Page) => page.getByRole("list", { name: "Personnages" }).getByRole("listitem");
const importFile = (page: Page, text: string) => page.getByLabel("Fichier de personnages").setInputFiles({ name: "personnages.json", mimeType: "application/json", buffer: Buffer.from(text) });

async function create(page: Page, name: string) {
  await page.goto("/creer-un-personnage/");
  await page.getByLabel("Nom du personnage").fill(name);
  await expect(page).toHaveURL(/\?id=[0-9a-f]{16}$/);
}

async function exportAll(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tout exporter" }).click()]);
  return readFileSync(await download.path(), "utf8");
}

test("several characters are kept, reopened, duplicated and deleted", async ({ page }) => {
  await page.goto("/creer-un-personnage/");
  await page.getByRole("link", { name: "Mes personnages" }).first().click();
  await expect(page.getByText("Aucun personnage pour l'instant.")).toBeVisible();

  await create(page, "Kyra");
  await create(page, "Harsk");
  await page.goto(LIST);
  await expect(cards(page).getByRole("heading")).toHaveText(["Harsk", "Kyra"]);

  await page.getByRole("link", { name: "Kyra" }).click();
  await expect(page.getByLabel("Nom du personnage")).toHaveValue("Kyra");
  await page.getByLabel("Nom du personnage").fill("Kyra la Pieuse");
  await page.goBack();
  await expect(cards(page).getByRole("heading")).toHaveText(["Kyra la Pieuse", "Harsk"]);

  await page.getByRole("button", { name: "Dupliquer Harsk" }).click();
  await expect(cards(page)).toHaveCount(3);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Supprimer Harsk", exact: true }).click();
  await expect(page.getByRole("status")).toBeFocused();
  await expect(cards(page).getByRole("heading")).toHaveText(["Harsk (copie)", "Kyra la Pieuse"]);
});

test("a file moves the characters to another browser", async ({ page, browser, baseURL }) => {
  await create(page, "Kyra");
  await page.goto(LIST);
  const text = await exportAll(page);

  const other = await browser.newPage({ baseURL });
  await other.goto(LIST);
  await importFile(other, text);
  await expect(other.getByRole("heading", { name: "Importer ces personnages ?" })).toBeFocused();
  await expect(cards(other)).toHaveCount(0);
  await other.getByRole("button", { name: "Importer", exact: true }).click();
  await expect(cards(other).getByRole("heading")).toHaveText(["Kyra"]);
  await other.close();
});

test("importing a character already here asks what to do", async ({ page }) => {
  await create(page, "Kyra");
  await page.goto(LIST);
  const text = await exportAll(page);
  await importFile(page, text);
  await expect(page.getByText("déjà ici, même version")).toBeVisible();
  await page.getByRole("button", { name: "Garder les deux" }).click();
  await expect(cards(page)).toHaveCount(2);
  await importFile(page, text);
  await page.getByRole("button", { name: "Remplacer ceux d'ici" }).click();
  await expect(page.getByRole("status")).toHaveText("1 personnage importé.");
  await expect(cards(page)).toHaveCount(2);
});

test("a wrong file changes nothing", async ({ page }) => {
  await create(page, "Kyra");
  await page.goto(LIST);
  const file = JSON.parse(await exportAll(page)) as { characters: object[] };
  await importFile(page, JSON.stringify({ ...file, characters: [...file.characters, { id: "x" }] }));
  await expect(page.getByRole("status")).toContainText("Le personnage n° 2 du fichier est invalide");
  await expect(cards(page)).toHaveCount(1);
});

test("a damaged character is listed and can be removed", async ({ page }) => {
  await page.goto(LIST);
  await page.evaluate(() => localStorage.setItem("pf2-personnage:0123456789abcdef", "{"));
  await page.reload();
  await expect(cards(page).getByRole("heading")).toHaveText(["Personnage illisible"]);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Supprimer" }).click();
  await expect(cards(page)).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`no accessibility violation, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await create(page, "Kyra");
    await page.goto(LIST);
    await importFile(page, await exportAll(page));
    await expect(page.getByRole("button", { name: "Garder les deux" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
  });
}

test.describe("phone", () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("the list fits the screen, even with a long name", async ({ page }) => {
    await create(page, "K".repeat(60));
    await page.goto(LIST);
    await expect(cards(page)).toHaveCount(1);
    expect(await page.evaluate(() => window.innerWidth)).toBe(viewport.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});
