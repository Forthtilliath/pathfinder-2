import { beforeAll, describe, expect, it } from "vitest";
import { buildData } from "../src/lib/builder/build-data.ts";
import { buildLevelData } from "../src/lib/builder/build-levels.ts";
import { findEntry } from "../src/lib/data.ts";
import { OPEN_FEATS } from "../src/lib/builder/gifts.ts";
import { CLASS_CASTING } from "../src/lib/builder/class-rules.ts";
import { emptyDraft, parseDraft } from "../src/lib/builder/draft.ts";
import { addExperience, emptyLevel, spellSlots } from "../src/lib/builder/levels.ts";
import { createPdf, pdfFileName } from "../src/lib/builder/pdf.ts";
import { indexData, reconcile, extraFeatLimit, givenFeats, type RulesIndex, takenFeats, withLevels } from "../src/lib/builder/rules.ts";
import { buildSheet } from "../src/lib/builder/sheet.ts";
import { levelMissing, stepIssues, visibleSteps } from "../src/lib/builder/steps.ts";
import type { BuilderData, Draft, LevelChoices } from "../src/lib/builder/types.ts";

let data: BuilderData;
let ix: RulesIndex;
beforeAll(() => {
  const base = buildData();
  data = withLevels(base, buildLevelData(base.ancestries));
  ix = indexData(data);
});

const make = (changes: Partial<Draft>): Draft => reconcile({ ...emptyDraft(), ...changes }, ix);
const sheet = (changes: Partial<Draft>) => buildSheet(make(changes), ix);
const at = (changes: Partial<LevelChoices>): LevelChoices => ({ ...emptyLevel(), ...changes });
/** Dwarf fighter: Str +4, Dex +1, Con +3, Wis +1. */
const fighter = (changes: Partial<Draft> = {}): Partial<Draft> => ({
  name: "Brunhild",
  ancestry: "nain",
  ancestryBoosts: [null, null, "str"],
  background: "artisan",
  backgroundBoosts: ["str", "con"],
  classId: "guerrier",
  keyAttribute: "str",
  freeBoosts: ["str", "dex", "con", "cha"],
  ...changes,
});

describe("experience", () => {
  it("gives a level every 1,000 points and keeps the rest", () => {
    expect(addExperience({ level: 1, xp: 950 }, 80)).toEqual({ level: 2, xp: 30 });
    expect(addExperience({ level: 1, xp: 0 }, 2500)).toEqual({ level: 3, xp: 500 });
    expect(addExperience({ level: 3, xp: 100 }, -400)).toEqual({ level: 3, xp: 0 });
    expect(addExperience({ level: 19, xp: 900 }, 5000)).toEqual({ level: 20, xp: 999 });
  });
});

describe("class progression", () => {
  it("gives every class its choices", () => {
    for (const c of data.classes) {
      const count = (key: "ancestryFeat" | "generalFeat" | "boosts" | "classFeat") => c.progress.filter((p) => p[key]).length;
      expect([c.progress.length, count("ancestryFeat"), count("generalFeat"), count("boosts"), count("classFeat")], c.id).toEqual([19, 4, 5, 4, 10]);
      expect(c.feats.some((id) => ix.feats.get(id)?.level === 20), c.id).toBe(true);
    }
  });

  it("raises every class to its final proficiencies", () => {
    for (const c of data.classes) {
      const choices = Object.fromEntries(c.groups.map((g) => [g.id, g.options.slice(0, g.pick).map((o) => o.id)]));
      const s = sheet({ classId: c.id, choices, level: 20 });
      expect(s.perception!.rank, c.id).toBeGreaterThanOrEqual(2);
      expect(s.strikes.at(-1)!.attacks[0], c.id).toBeGreaterThanOrEqual(24);
      if (c.casting) expect(s.spellDc, c.id).toBeGreaterThanOrEqual(10 + 20 + (c.casting.bounded ? 6 : 8));
    }
  });
});

describe("a character above level 1", () => {
  it("computes a level 5 fighter", () => {
    const s = sheet(fighter({ level: 5, weaponGroup: "Épée", weapons: ["epee-longue", "hache-d-armes"], levels: { 5: at({ boosts: ["str", "dex", "con", "wis"] }) } }));
    const mod = (id: string) => s.attributes.find((a) => a.id === id)!.mod;
    // From +4, one boost is only half a point.
    expect([mod("str"), mod("dex"), mod("con")]).toEqual([4, 2, 4]);
    expect(s.hp).toBe(10 + 5 * (10 + 4));
    // Master (5 + 6) with swords, expert (5 + 4) with axes.
    expect(s.strikes.slice(0, 2).map((k) => k.attacks[0])).toEqual([15, 13]);
  });

  it("applies runes and weapon specialization", () => {
    const s = sheet(fighter({ level: 7, weaponGroup: "Épée", weapons: ["epee-longue"], runes: { attack: 1, striking: 1, armor: 1, resilient: 1 } }));
    expect(s.strikes[0].attacks[0]).toBe(4 + 7 + 6 + 1);
    expect(s.strikes[0].damage).toMatch(/^2d8\+7 /);
    const plain = sheet(fighter({ level: 7 }));
    expect([s.ac - plain.ac, s.saves[0].total - plain.saves[0].total]).toEqual([1, 1]);
  });

  it("follows the doctrine of a cleric", () => {
    const priest = (doctrine: string, level: number) => sheet({ classId: "pretre", choices: { doctrine: [doctrine] }, deity: "sarenrae", weapons: ["cimeterre"], level });
    // 10 + Wisdom 1 + level 19 + legendary 8, or master 6.
    expect([priest("pretre-cloitre", 19).spellDc, priest("pretre-combattant", 19).spellDc]).toEqual([38, 36]);
    expect(priest("pretre-combattant", 19).strikes[0].attacks[0] - priest("pretre-cloitre", 19).strikes[0].attacks[0]).toBe(2);
  });

  it("lets a monk choose three saves", () => {
    const levels = { 7: at({ save: "will" }), 11: at({ save: "will" }), 15: at({ save: "will" }) };
    const d = make({ classId: "moine", level: 15, levels });
    expect([d.levels[7].save, d.levels[11].save, d.levels[15].save]).toEqual(["will", null, "will"]);
    expect(buildSheet(d, ix).saves.find((s) => s.name === "Volonté")!.rank).toBe(4);
  });

  it("caps skill increases by level", () => {
    const up = at({ skillIncrease: "athletisme" });
    const d = make(fighter({ skillChoice: "athletisme", level: 7, levels: { 3: up, 5: up, 7: up } }));
    expect([3, 5, 7].map((l) => d.levels[l].skillIncrease)).toEqual(["athletisme", null, "athletisme"]);
    expect(buildSheet(d, ix).skills.find((s) => s.id === "athletisme")!.rank).toBe(3);
  });

  it("keeps the choices of the levels above when going down, drops the feats that do not fit", () => {
    const feat = data.feats.find((f) => f.category === "Général" && f.level === 7)!.id;
    const levels = { 3: at({ generalFeat: feat }), 7: at({ generalFeat: feat }) };
    const up = make(fighter({ level: 7, levels }));
    expect([up.levels[3].generalFeat, up.levels[7].generalFeat]).toEqual([null, feat]);
    const down = reconcile({ ...up, level: 2 }, ix);
    expect(buildSheet(down, ix).feats.some((f) => f.source === "niveau 7")).toBe(false);
    expect(reconcile({ ...down, level: 7 }, ix).levels[7].generalFeat).toBe(feat);
  });

  it("takes a feat once, unless its text allows more", () => {
    const skillFeats = data.feats.filter((f) => f.category === "Compétence" && f.level === 1);
    const once = skillFeats.find((f) => !f.repeatable)!.id;
    const twice = (id: string) => make(fighter({ level: 4, levels: { 2: at({ skillFeat: id }), 4: at({ skillFeat: id }) } }));
    expect([twice(once).levels[2].skillFeat, twice(once).levels[4].skillFeat]).toEqual([once, null]);
    expect(twice("assurance").levels[4].skillFeat).toBe("assurance");
    expect(takenFeats(twice(once), ix, 4, "skillFeat").has(once)).toBe(true);
    expect(takenFeats(twice(once), ix, 2, "skillFeat").has(once)).toBe(false);
    expect(takenFeats(twice("assurance"), ix, 4, "skillFeat").has("assurance")).toBe(false);
  });

  it("says what a level still offers", () => {
    const d = make(fighter({ level: 5 }));
    expect(levelMissing(d, ix, 5)).toEqual(["primes d'attributs", "don ancestral", "amélioration de compétence", "groupe d'armes"]);
    expect(stepIssues("levels", d, ix)).toHaveLength(4);
    expect(visibleSteps(make(fighter()), ix).some((s) => s.id === "levels")).toBe(false);
  });
});

describe("spells by level", () => {
  it("counts the slots", () => {
    expect(spellSlots(CLASS_CASTING.magicien, 1)).toEqual([2]);
    expect(spellSlots(CLASS_CASTING.magicien, 4)).toEqual([3, 3]);
    expect(spellSlots(CLASS_CASTING.ensorceleur, 5)).toEqual([4, 4, 3]);
    expect(spellSlots(CLASS_CASTING.barde, 20)).toEqual([3, 3, 3, 3, 3, 3, 3, 3, 3, 1]);
    expect(spellSlots(CLASS_CASTING.magus, 3)).toEqual([2, 1]);
    expect(spellSlots(CLASS_CASTING.magus, 20)).toEqual([0, 0, 0, 0, 0, 0, 0, 2, 2]);
  });

  it("refuses the ranks out of reach", () => {
    const spell = data.spells.find((s) => s.rank === 3 && s.traditions.includes("Arcanique"))!.id;
    expect(make({ classId: "magicien", level: 4, spells: [spell] }).spells).toEqual([]);
    expect(make({ classId: "magicien", level: 5, spells: [spell] }).spells).toEqual([spell]);
  });
});

describe("spells beyond the picks", () => {
  const animist = (changes: Partial<Draft> = {}) =>
    make({ classId: "animiste", choices: { apparitions: ["avant-garde-des-eaux-rugissantes", "berger-des-vents-erratiques"] }, ...changes });

  it("adds the spells of the apparitions, up to the ranks reached", () => {
    const first = buildSheet(animist(), ix).spells!;
    expect(first.givenCantrips).toEqual(["Aspersion réveillante", "Bourrasque tranchante"]);
    expect(first.ranks.map((r) => r.given)).toEqual([["Poussée hydraulique", "Vent arrière"]]);
    expect(buildSheet(animist({ level: 3 }), ix).spells!.ranks[1].given).toEqual(["Brume", "Brise propulsive"]);
  });

  it("finds the spells of every apparition, bloodline and mystery", () => {
    for (const [classId, group] of [["animiste", "apparitions"], ["ensorceleur", "lignage"], ["oracle", "mystere"]])
      for (const option of data.classes.find((c) => c.id === classId)!.groups.find((g) => g.id === group)!.options) expect(option.spells?.length, option.id).toBeGreaterThan(3);
  });

  it("asks to remove the spells above the limit, extra ones aside", () => {
    const cantrips = data.spells.filter((s) => s.cantrip && s.traditions.includes("Divine")).slice(0, 3).map((s) => s.id);
    expect(stepIssues("spells", animist({ cantrips }), ix)).toContain("Retirez 1 tour de magie.");
    const moved = animist({ cantrips: cantrips.slice(0, 2), extraSpells: cantrips.slice(2) });
    expect(stepIssues("spells", moved, ix)).toEqual(["Choisissez encore 1 sort de rang 1."]);
    expect(buildSheet(moved, ix).spells!.givenCantrips).toHaveLength(3);
  });
});

describe("extra feats", () => {
  it("gives the named feats of the choices once their level comes", () => {
    const shaman = (level: number) => givenFeats(make({ classId: "animiste", choices: { pratique: ["chaman"] }, level }), ix).map((f) => f.id);
    expect([shaman(1), shaman(2)]).toEqual([["familier-spirituel-animiste"], ["familier-spirituel-animiste", "familier-ameliore"]]);
  });

  it("counts the feats left to pick, and those of the GM once stated", () => {
    const human = make({ ancestry: "humain", heritage: "humain-polyvalent", classId: "roublard" });
    expect(extraFeatLimit(human, ix)).toBe(2);
    expect(stepIssues("extras", human, ix)).toEqual(["Indiquez combien de dons votre MJ vous accorde, ou « Aucun ».", "Choisissez encore 2 dons."]);
    expect(stepIssues("extras", make({ classId: "moine", bonusFeats: 0 }), ix)).toEqual([]);
    expect(stepIssues("extras", make({ classId: "moine", bonusFeats: 0, extraFeats: ["assurance"] }), ix)).toHaveLength(1);
  });

  it("only names entries that exist", () => {
    for (const key of Object.keys(OPEN_FEATS)) {
      const [collection, id] = key.split("/");
      expect(findEntry(collection as "heritages" | "classFeatures", id), key).toBeDefined();
    }
  });
});

describe("saved levels", () => {
  it("reads a draft saved before the levels", () => {
    const { bonusFeats, extraSpells, level, xp, levels, weaponGroup, runes, earned, ...old } = emptyDraft();
    expect(parseDraft(old)).toEqual({ ...old, bonusFeats, extraSpells, level, xp, levels, weaponGroup, runes, earned });
  });

  it.each([
    ["level", { level: 21 }],
    ["experience", { xp: 1000 }],
    ["level key", { levels: { 1: emptyLevel() } }],
    ["level choice", { levels: { 2: { ...emptyLevel(), classFeat: "<b>" } } }],
    ["save", { levels: { 2: { ...emptyLevel(), save: "luck" } } }],
    ["runes", { runes: { attack: 4, striking: 0, armor: 0, resilient: 0 } }],
    ["money", { earned: -1 }],
    ["bonus feats", { bonusFeats: 11 }],
    ["extra spell", { extraSpells: ["<b>"] }],
  ])("refuses a wrong %s", (_label, changes) => {
    expect(parseDraft({ ...emptyDraft(), ...changes })).toBeNull();
  });

  it("draws a level 20 character", async () => {
    const d = make({ name: "Ezren", classId: "magicien", ancestry: "humain", level: 20, spells: data.spells.filter((s) => !s.cantrip && s.traditions.includes("Arcanique")).slice(0, 60).map((s) => s.id) });
    expect((await createPdf(buildSheet(d, ix))).length).toBeGreaterThan(5000);
    expect(pdfFileName(buildSheet(d, ix))).toBe("ezren-niveau-20.pdf");
  });
});