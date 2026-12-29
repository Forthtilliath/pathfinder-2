/** Multiclassing: every dedication of a class, what it gives and what it asks. */
import { describe, expect, it } from "vitest";
import { dedicationMissing, dedicationWarnings } from "../src/lib/builder/archetype-checks.ts";
import { DEDICATIONS, FEAT_RANKS } from "../src/lib/builder/archetype-rules.ts";
import { buildData } from "../src/lib/builder/build-data.ts";
import { buildLevelData } from "../src/lib/builder/build-levels.ts";
import { archetypeSlots, dedications, emptyArchetype } from "../src/lib/builder/dedications.ts";
import { emptyDraft, parseDraft } from "../src/lib/builder/draft.ts";
import { classRanks, emptyLevel } from "../src/lib/builder/levels.ts";
import { extraFeatLimit, featFits, givenFeats, indexData, reconcile, skillPlan, withLevels } from "../src/lib/builder/rules.ts";
import { buildSheet } from "../src/lib/builder/sheet.ts";
import { stepIssues, visibleSteps } from "../src/lib/builder/steps.ts";
import type { ArchetypeChoices, Draft } from "../src/lib/builder/types.ts";
import { findEntry, plainText } from "../src/lib/data.ts";

const base = buildData();
const ix = indexData(withLevels(base, buildLevelData(base.ancestries)));

/** Class feats by level, on top of the choices given. */
const character = (classId: string, level: number, classFeats: Record<number, string>, changes: Partial<Draft> = {}): Draft =>
  reconcile(
    { ...emptyDraft(), classId, level, ancestry: "humain", levels: Object.fromEntries(Object.entries(classFeats).map(([l, classFeat]) => [l, { ...emptyLevel(), classFeat }])), ...changes },
    ix,
  );
const choices = (id: string, changes: Partial<ArchetypeChoices>): Pick<Draft, "archetypes"> => ({ archetypes: { [id]: { ...emptyArchetype(), ...changes } } });
const ranks = (d: Draft) => classRanks(d, ix.classes.get(d.classId!), []);
const hp = (d: Draft) => buildSheet(d, ix).hp!;

describe.each(Object.entries(DEDICATIONS))("%s", (id, rule) => {
  const cls = ix.classes.get(rule.classId)!;

  it("only names feats, skills and choices that exist", () => {
    const { casting } = rule;
    const feats = [id, rule.resilience, ...(rule.feats ?? []), ...(casting ? Object.values(casting.feats) : [])].filter((f) => !!f) as string[];
    expect(feats.filter((f) => !ix.feats.has(f))).toEqual([]);
    expect([...(rule.skills ?? []), ...(rule.choice ?? [])].filter((s) => !ix.skills.has(s))).toEqual([]);
    expect(cls.groups.some((g) => g.id === rule.group)).toBe(rule.group !== undefined);
    if (casting) expect([casting.mode, casting.attributes.includes(cls.spellAttribute ?? cls.keyAttributes[0])]).toEqual([cls.casting!.mode, true]);
  });

  it("asks the attributes printed in its prerequisites", () => {
    const names = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };
    const printed = ix.feats.get(id)!.prerequisites ?? "";
    expect(Object.entries(names).flatMap(([a, name]) => (printed.includes(`${name} +2`) ? [a] : [])).sort()).toEqual([...rule.requires].sort());
  });

  it("trains the skills named in its text", () => {
    const text = plainText(findEntry("feats", id)!.description.value).toLowerCase();
    for (const skill of [...(rule.skills ?? []), ...(rule.choice ?? [])]) expect(text).toContain(ix.skills.get(skill)!.name.toLowerCase());
  });

  it("is refused to its own class, in every slot", () => {
    expect(featFits("classFeat", ix.feats.get(id), 2, cls, new Set())).toBe(false);
    expect(character(rule.classId, 2, { 2: id }, { extraFeats: [id] })).toMatchObject({ levels: { 2: { classFeat: null } }, extraFeats: [] });
  });

  it("can be completed", () => {
    const classId = rule.classId === "guerrier" ? "roublard" : "guerrier";
    const group = cls.groups.find((g) => g.id === rule.group);
    const first = character(classId, 2, { 2: id }, { deity: rule.deity ? "iomedae" : null, ...choices(id, { option: group?.options[0].id ?? null, tradition: "Occulte" }) });
    const skill = skillPlan(first, ix).choices.get(id)?.[0] ?? null;
    const d = reconcile({ ...first, archetypes: { [id]: { ...first.archetypes[id], skill } } }, ix);
    const [ded] = dedications(d);
    expect(dedicationMissing(ded, d, ix)).toEqual([]);
    expect(dedicationWarnings(ded, d, ix)).toHaveLength(1);
    expect(parseDraft(d)).toEqual(d);
    expect(reconcile(d, ix)).toEqual(d);
  });
});

it("raises known proficiencies with feats that exist", () => {
  expect(Object.keys(FEAT_RANKS).filter((id) => !ix.feats.has(id))).toEqual([]);
});

describe("spells of an archetype", () => {
  const wizard = { 2: "devouement-magicien", 4: "incantation-basique-du-magicien", 8: "amplitude-arcanique", 12: "incantation-experte-du-magicien", 18: "incantation-maitre-du-magicien" };
  const casting = DEDICATIONS["devouement-magicien"].casting!;
  const slots = (level: number) => archetypeSlots(character("guerrier", level, wizard), casting);

  it("opens the slots printed in the rules, breadth included", () => {
    expect([2, 4, 6, 7].map(slots)).toEqual([[], [1], [1, 1], [1, 1]]);
    expect(slots(8)).toEqual([2, 1, 1]);
    expect(slots(12)).toEqual([2, 2, 1, 1]);
    expect(slots(16)).toEqual([2, 2, 2, 2, 1, 1]);
    expect(slots(20)).toEqual([2, 2, 2, 2, 2, 2, 1, 1]);
  });

  it("gives a spells step to a class without spells, and says what is missing", () => {
    const d = character("guerrier", 4, wizard, choices("devouement-magicien", { cantrips: ["bouclier", "apaiser"], spells: ["coup-assure", "agrandissement"] }));
    expect(visibleSteps(d, ix).some((s) => s.id === "spells")).toBe(true);
    // Not arcane, not a cantrip, or of a rank still closed: dropped.
    expect(d.archetypes["devouement-magicien"]).toMatchObject({ cantrips: ["bouclier"], spells: ["coup-assure"] });
    expect(stepIssues("spells", d, ix)).toEqual(["Choisissez encore 1 tour de magie (archétype magicien)."]);
    expect(visibleSteps(character("guerrier", 4, {}), ix).some((s) => s.id === "spells")).toBe(false);
  });

  it("follows the feats for the proficiency", () => {
    expect([2, 12, 18].map((level) => ranks(character("guerrier", level, wizard)).spellcasting)).toEqual([1, 2, 3]);
  });
});

describe("what a dedication gives", () => {
  it("replaces a skill already trained by one to choose", () => {
    const without = skillPlan(character("magicien", 2, {}), ix);
    const same = skillPlan(character("magicien", 2, { 2: "devouement-necromancien" }, { background: "astrologue" }), ix);
    const background = skillPlan(character("magicien", 2, {}, { background: "astrologue" }), ix);
    expect(background.granted.has("occultisme")).toBe(true);
    expect([same.picks - background.picks, same.granted.size - background.granted.size]).toEqual([1, 0]);
    expect(skillPlan(character("magicien", 2, { 2: "devouement-necromancien" }), ix).picks).toBe(without.picks);
  });

  it("trains in armor and martial weapons", () => {
    expect(ranks(character("magicien", 2, { 2: "devouement-champion" }))).toMatchObject({ light: 1, medium: 1, heavy: 0 });
    expect(ranks(character("roublard", 2, { 2: "devouement-gardien" })).heavy).toBe(0);
    expect(ranks(character("magicien", 2, { 2: "devouement-guerrier" })).martial).toBe(1);
    expect(ranks(character("magicien", 13, { 2: "devouement-champion" })).medium).toBe(2);
  });

  it("adds hit points for each feat of the archetype", () => {
    const feats = { 2: "devouement-guerrier", 4: "resilience-du-guerrier" };
    expect(hp(character("magicien", 6, feats)) - hp(character("magicien", 6, {}))).toBe(6);
    expect(hp(character("magicien", 6, { ...feats, 6: "cogneur-reactif" })) - hp(character("magicien", 6, {}))).toBe(9);
  });

  it("gives feats, and opens those the player picks", () => {
    expect(givenFeats(character("magicien", 2, { 2: "devouement-inventeur" }), ix).map((f) => f.id)).toContain("inventeur-de-genie");
    const limit = (feats: Record<number, string>) => extraFeatLimit(character("magicien", 6, feats), ix) - extraFeatLimit(character("magicien", 6, {}), ix);
    expect(limit({ 2: "devouement-roublard" })).toBe(1);
    expect(limit({ 2: "devouement-roublard", 4: "ruse-basique", 6: "ruse-avancee" })).toBe(3);
  });

  it("changes the fist of a monk's pupil", () => {
    expect(buildSheet(character("guerrier", 2, { 2: "devouement-moine" }), ix).strikes.at(-1)!.damage).toMatch(/^1d6/);
  });
});

it("accepts dedications taken as extra feats", () => {
  const d = character("guerrier", 2, {}, { extraFeats: ["devouement-barde"], bonusFeats: 1 });
  expect(skillPlan(d, ix).granted.get("occultisme")).toBe("archétype Barde");
  expect(stepIssues("extras", d, ix)).toEqual(["Complétez : archétype barde (muse)."]);
});

it("warns about a second dedication taken too early", () => {
  const warnings = (feats: Record<number, string>) => {
    const d = character("magicien", 8, feats, { keyAttribute: "int", freeBoosts: ["str", "dex", "con", "cha"], ancestryBoosts: ["str", "dex"] });
    return dedications(d).at(-1)!.id === "devouement-barde" ? dedicationWarnings(dedications(d).at(-1)!, d, ix).filter((w) => w.includes("deuxième")) : null;
  };
  expect(warnings({ 2: "devouement-guerrier", 4: "devouement-barde" })).toHaveLength(1);
  expect(warnings({ 2: "devouement-guerrier", 4: "resilience-du-guerrier", 6: "cogneur-reactif", 8: "devouement-barde" })).toEqual([]);
});

describe("saved archetypes", () => {
  const saved = (archetypes: unknown) => parseDraft({ ...emptyDraft(), archetypes });
  const valid = emptyArchetype();

  it("reads drafts saved before them, and removes unknown keys", () => {
    expect(parseDraft({ ...emptyDraft(), archetypes: undefined })).toBeNull();
    const old = Object.fromEntries(Object.entries(emptyDraft()).filter(([key]) => key !== "archetypes"));
    expect(parseDraft(old)).toEqual(emptyDraft());
    expect(saved({ "devouement-barde": { ...valid, evil: "<script>" } })?.archetypes).toEqual({ "devouement-barde": valid });
  });

  it.each([
    ["not an object", []],
    ["a bad feat id", { "<b>": valid }],
    ["a missing field", { "devouement-barde": { option: null } }],
    ["an unknown tradition", { "devouement-barde": { ...valid, tradition: "Vaudou" } }],
    ["too many spells", { "devouement-barde": { ...valid, spells: Array(31).fill("a") } }],
    ["a spell that is not an id", { "devouement-barde": { ...valid, cantrips: [{}] } }],
    ["too many archetypes", Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`a${i}`, valid]))],
  ])("refuses %s", (_, archetypes) => {
    expect(saved(archetypes)).toBeNull();
  });
});
