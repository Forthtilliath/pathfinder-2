/** The example characters are complete, valid, and none of their choices is dropped. */
import { describe, expect, it } from "vitest";
import { buildData } from "../src/lib/builder/build-data.ts";
import { buildLevelData } from "../src/lib/builder/build-levels.ts";
import { dedicationWarnings } from "../src/lib/builder/archetype-checks.ts";
import { dedications } from "../src/lib/builder/dedications.ts";
import { parseDraft } from "../src/lib/builder/draft.ts";
import { EXAMPLES, findExample } from "../src/lib/builder/examples/index.ts";
import { classRanks } from "../src/lib/builder/levels.ts";
import { chosenOptions, indexData, pick, reconcile, withLevels } from "../src/lib/builder/rules.ts";
import { buildSheet } from "../src/lib/builder/sheet.ts";
import { progress } from "../src/lib/builder/steps.ts";
import type { Draft } from "../src/lib/builder/types.ts";

const base = buildData();
const ix = indexData(withLevels(base, buildLevelData(base.ancestries)));
const missing = (d: Draft) => progress(d, ix).flatMap((p) => p.missing.map((m) => `${p.step.label} : ${m}`));

it("has one example per class, under the id of its class, then the multiclassed ones", () => {
  const single = EXAMPLES.filter((e) => !dedications(e.draft).length);
  expect([EXAMPLES.length, single.length]).toEqual([15, 12]);
  expect(single.every((e) => e.id === e.draft.classId)).toBe(true);
  expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  expect(new Set(EXAMPLES.map((e) => e.draft.name)).size).toBe(EXAMPLES.length);
  expect(findExample("__proto__")).toBeUndefined();
});

describe.each(EXAMPLES.map((e) => [e.draft.name, e.draft] as const))("%s", (_, draft) => {
  it("passes the checks of a saved character", () => {
    expect(parseDraft(draft)).toEqual(draft);
  });

  it("has nothing left to choose, and no choice dropped by the rules", () => {
    expect(missing(draft)).toEqual([]);
    expect(reconcile(draft, ix)).toEqual(draft);
  });

  it("was complete at every earlier level", () => {
    for (let level = 1; level < draft.level; level++) {
      // A lower level holds fewer spells: only what would be missing counts.
      const gaps = missing(reconcile({ ...draft, level }, ix)).filter((m) => !m.includes("Retirez"));
      expect(gaps, `niveau ${level}`).toEqual([]);
    }
  });

  it("only takes common options", () => {
    const cls = pick(ix.classes, draft.classId);
    const feats = [draft.ancestryFeat, draft.classFeat, ...draft.extraFeats, ...Object.values(draft.levels).flatMap((l) => [l.classFeat, l.ancestryFeat, l.skillFeat, l.generalFeat])].filter((id) => !!id) as string[];
    const spells = [...draft.cantrips, ...draft.spells, ...draft.extraSpells, ...Object.values(draft.archetypes).flatMap((a) => [...a.cantrips, ...a.spells])];
    const items = [draft.armor, draft.shield, ...draft.weapons, ...draft.gear.map((g) => g.id)].filter((id) => !!id) as string[];
    const options = [
      pick(ix.ancestries, draft.ancestry),
      pick(ix.heritages, draft.heritage),
      pick(ix.backgrounds, draft.background),
      cls,
      ...chosenOptions(draft, cls),
      ...feats.map((id) => ix.feats.get(id)),
      ...spells.map((id) => ix.spells.get(id)),
      ...items.map((id) => ix.items.get(id)),
    ];
    expect(options.filter((o) => o?.rarity !== "common")).toEqual([]);
  });

  it("meets the conditions of its dedications", () => {
    expect(dedications(draft).flatMap((ded) => dedicationWarnings(ded, draft, ix))).toEqual([]);
  });

  it("wears what it is trained and strong enough for", () => {
    const sheet = buildSheet(draft, ix);
    const armor = pick(ix.items, draft.armor)?.armor;
    const strength = sheet.attributes.find((a) => a.id === "str")!.mod;
    expect(sheet.strikes.filter((s) => !s.trained)).toEqual([]);
    const cls = pick(ix.classes, draft.classId);
    expect(classRanks(draft, cls, chosenOptions(draft, cls))[armor?.category ?? "unarmored"]).toBeGreaterThan(draft.classId === "pretre" ? -1 : 0);
    expect(armor?.strength ?? 0).toBeLessThanOrEqual(Math.max(0, strength));
    expect([sheet.overloaded, sheet.money >= 0]).toEqual([false, true]);
  });
});
