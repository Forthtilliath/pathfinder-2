/** The level-by-level history gives back the whole character. */
import { describe, expect, it } from "vitest";
import { buildData } from "../src/lib/builder/build-data.ts";
import { buildLevelData } from "../src/lib/builder/build-levels.ts";
import { emptyDraft } from "../src/lib/builder/draft.ts";
import { EXAMPLES, findExample } from "../src/lib/builder/examples/index.ts";
import { type LevelStep, progression } from "../src/lib/builder/progression.ts";
import { indexData, withLevels } from "../src/lib/builder/rules.ts";
import { buildSheet } from "../src/lib/builder/sheet.ts";

const base = buildData();
const ix = indexData(withLevels(base, buildLevelData(base.ancestries)));
const steps = (id: string) => progression(findExample(id)!.draft, ix);
const names = (list: LevelStep[], title: string) => list.flatMap((s) => s.entries.filter((e) => e.title.startsWith(title)).flatMap((e) => e.names));

describe.each(EXAMPLES.map((e) => [e.id, e.draft] as const))("%s", (_, draft) => {
  const reached = progression(draft, ix).slice(0, draft.level);
  const sheet = buildSheet(draft, ix);

  it("adds up to the hit points of the sheet", () => {
    const gained = reached.map((s) => Number(/^\+?(\d+) points de vie$/.exec(s.gains[0])![1]));
    expect(gained.reduce((a, b) => a + b, 0)).toBe(sheet.hp);
  });

  it("shows every feat, skill and spell once, with nothing missing", () => {
    expect(reached.flatMap((s) => s.entries.filter((e) => e.missing))).toEqual([]);
    expect(names(reached, "Don").sort()).toEqual(sheet.feats.map((f) => f.name).sort());
    expect(names(reached, "Compétences").sort()).toEqual(sheet.skills.filter((s) => s.rank > 0).map((s) => s.name).sort());
    const spells = sheet.spells ? [...sheet.spells.cantrips, ...sheet.spells.givenCantrips, ...sheet.spells.ranks.flatMap((r) => [...r.names, ...r.given])] : [];
    spells.push(...sheet.archetypeSpells.flatMap((a) => [...a.cantrips, ...a.ranks.flatMap((r) => r.names)]));
    expect([...names(reached, "Tours de magie"), ...names(reached, "Sorts")].sort()).toEqual(spells.sort());
  });
});

it("shows what a level gives, past or to come", () => {
  const wizard = steps("magicien");
  expect(wizard).toHaveLength(20);
  expect(wizard[4].gains).toEqual(expect.arrayContaining(["Constitution +3", "Réflexes : expert", "Sorts de rang 3 : 2 par jour"]));
  expect(wizard[4].entries).toContainEqual({ title: "Sorts de rang 3", names: ["Rapidité", "Lenteur"], missing: 0 });
  expect(wizard[5].entries).toContainEqual({ title: "Sorts de rang 3", names: [], missing: 1 });
  expect(wizard[5].entries).toContainEqual({ title: "Don de classe", names: [], missing: 1 });
  expect(steps("guerrier")[4].entries).toContainEqual({ title: "Groupe d'armes", names: ["Marteau"], missing: 0 });
  expect(steps("moine")[6].entries).toContainEqual({ title: "Jet de sauvegarde", names: [], missing: 1 });
});

it("shows an archetype at the level it was taken, with the spells and feats it opens later", () => {
  const fighter = steps("guerrier-magicien");
  expect(fighter[1].entries).toContainEqual({ title: "Compétences reçues", names: ["Arcanes"], missing: 0 });
  expect(fighter[1].entries).toContainEqual({ title: "Tours de magie (magicien)", names: ["Bouclier", "Arc électrique"], missing: 0 });
  expect(fighter[5].entries).toContainEqual({ title: "Sorts de rang 2 (magicien)", names: ["Agrandissement"], missing: 0 });
  expect(fighter[7].entries).toContainEqual({ title: "Sorts de rang 3 (magicien)", names: [], missing: 1 });
  expect(steps("roublard-guerrier")[3].entries).toContainEqual({ title: "Dons en plus", names: ["Charge soudaine"], missing: 0 });
});

it("needs a class, and says what is missing at the current level", () => {
  expect(progression(emptyDraft(), ix)).toEqual([]);
  const [first, second] = progression({ ...emptyDraft(), classId: "guerrier", level: 2 }, ix);
  expect(first.entries).toContainEqual({ title: "Don de classe", names: [], missing: 1 });
  expect(second.entries).toContainEqual({ title: "Compétences", names: [], missing: 3 });
});

it("follows every class up to level 20", () => {
  for (const { id } of base.classes) expect(progression({ ...emptyDraft(), classId: id, level: 20 }, ix), id).toHaveLength(20);
});
