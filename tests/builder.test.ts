import { beforeAll, describe, expect, it } from "vitest";
import { parseSlots } from "../src/lib/builder/attributes.ts";
import { buildData } from "../src/lib/builder/build-data.ts";
import { CHOICE_PROFICIENCIES, CLASS_CASTING, CLASS_GROUPS, CLASS_NOTES, SKILL_FIXES } from "../src/lib/builder/class-rules.ts";
import { emptyDraft, parseDraft } from "../src/lib/builder/draft.ts";
import { grantedSkills, parseBulk, parseMetres, parsePrice, parseTradition } from "../src/lib/builder/parse.ts";
import { createPdf, pdfFileName } from "../src/lib/builder/pdf.ts";
import { fitBoosts, indexData, reconcile, type RulesIndex, skillPlan } from "../src/lib/builder/rules.ts";
import { buildSheet, formatMoney } from "../src/lib/builder/sheet.ts";
import { stepIssues, visibleSteps } from "../src/lib/builder/steps.ts";
import type { BuilderData, Draft } from "../src/lib/builder/types.ts";

let data: BuilderData;
let ix: RulesIndex;
beforeAll(() => {
  data = buildData();
  ix = indexData(data);
});

const make = (changes: Partial<Draft>): Draft => reconcile({ ...emptyDraft(), ...changes }, ix);

/** Dwarf fighter: Str +4, Dex +1, Con +3, Int 0, Wis +1, Cha 0 (flaw, then a free boost). */
const fighter = (changes: Partial<Draft> = {}) =>
  make({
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

describe("parsing of the imported facts", () => {
  it("reads units, prices and bulk", () => {
    expect(parseMetres("7,5 m")).toBe(7.5);
    expect(parseMetres("–1,5 m")).toBe(-1.5);
    expect(parsePrice("15 po")).toBe(1500);
    expect(parsePrice("2 pa")).toBe(20);
    expect(parsePrice(undefined)).toBeNull();
    expect([parseBulk("L"), parseBulk("2"), parseBulk("—")]).toEqual([1, 20, 0]);
  });

  it("reads boosts, including the empty parts left by the import", () => {
    expect(parseSlots("Force, , libre").map((s) => s.length)).toEqual([1, 6]);
    expect(parseSlots("libre, libre,").map((s) => s.length)).toEqual([6, 6]);
    expect(parseSlots("Dextérité ou Sagesse, libre")[0]).toEqual(["dex", "wis"]);
  });

  it("reads the skills and tradition granted by a class choice", () => {
    const names = new Map([
      ["Duperie", "duperie"],
      ["Diplomatie", "diplomatie"],
      ["Société", "societe"],
      ["Religion", "religion"],
      ["Occultisme", "occultisme"],
    ]);
    expect(grantedSkills("Vous êtes qualifié en Duperie et en Diplomatie.", names)).toEqual({ skills: ["duperie", "diplomatie"], skillPicks: 0 });
    expect(grantedSkills("Vous êtes qualifié en Société et une des compétences suivantes de votre choix : Religion", names)).toEqual({
      skills: ["societe"],
      skillPicks: 1,
    });
    expect(grantedSkills("Vous êtes qualifié en Occultisme ou en Religion", names)).toEqual({ skills: [], skillPicks: 1 });
    expect(parseTradition("Tradition occulte Compétences de lignage")).toBe("Occulte");
    expect(parseTradition("Tradition variable (voir plus bas) … Tradition arcanique")).toBeUndefined();
  });
});

describe("builder data", () => {
  it("resolves every class rule to an entry", () => {
    const classes = new Map(data.classes.map((c) => [c.id, c]));
    for (const rules of [CLASS_GROUPS, CLASS_CASTING, CLASS_NOTES, SKILL_FIXES]) for (const id of Object.keys(rules)) expect(classes.has(id), id).toBe(true);
    const chosen = new Set<string>();
    for (const [id, groups] of Object.entries(CLASS_GROUPS)) {
      for (const g of groups) {
        const options = classes.get(id)!.groups.find((x) => x.id === g.id)!.options.map((o) => o.id);
        options.forEach((o) => chosen.add(o));
        for (const pattern of g.options) {
          const found = pattern.endsWith("*") ? options.some((o) => o.startsWith(pattern.slice(0, -1))) : options.includes(pattern);
          expect(found, `${id}: ${pattern}`).toBe(true);
        }
      }
    }
    for (const id of Object.keys(CHOICE_PROFICIENCIES)) expect(chosen.has(id), id).toBe(true);
  });

  it("gives every class its numbers", () => {
    for (const c of data.classes) {
      expect(c.hp, c.id).toBeGreaterThanOrEqual(6);
      expect(c.keyAttributes.length, c.id).toBeGreaterThan(0);
      expect(c.perception, c.id).toBeGreaterThan(0);
      expect(Math.min(...Object.values(c.saves)), c.id).toBeGreaterThan(0);
      expect(c.skillPicks, c.id).toBeGreaterThan(0);
      expect(c.attacks.unarmed, c.id).toBeGreaterThan(0);
      expect(c.defenses.unarmored, c.id).toBeGreaterThan(0);
      if (c.hasClassFeat) expect(c.feats.length, c.id).toBeGreaterThan(0);
    }
  });

  it("gives every ancestry its numbers, heritages and feats", () => {
    for (const a of data.ancestries) {
      expect(a.hp, a.id).toBeGreaterThan(0);
      expect(a.speed, a.id).toBeGreaterThan(0);
      expect(a.slots.length, a.id).toBeGreaterThanOrEqual(2);
      expect(data.heritages.some((h) => h.ancestry === a.id), a.id).toBe(true);
      expect(a.feats.length, a.id).toBeGreaterThan(0);
    }
  });
});

describe("rules", () => {
  it("computes a dwarf fighter", () => {
    const s = buildSheet(fighter({ armor: "cotte-de-mailles", weapons: ["epee-longue", "arc-court"], shield: "bouclier-en-bois" }), ix);
    expect(Object.fromEntries(s.attributes.map((a) => [a.id, a.mod]))).toEqual({ str: 4, dex: 1, con: 3, int: 0, wis: 1, cha: 0 });
    expect(s.hp).toBe(10 + 10 + 3);
    expect(s.ac).toBe(10 + 1 + 3 + 4);
    // Strength 4 meets the armor's threshold: no check penalty, no speed penalty left.
    expect(s.speed).toBe(6);
    expect(s.perception?.total).toBe(1 + 5);
    expect(s.saves.map((x) => x.total)).toEqual([3 + 5, 1 + 5, 1 + 3]);
    expect(s.classDc).toBe(17);
    expect(s.strikes[0]).toMatchObject({ attacks: [9, 4, -1], damage: "1d8+4 T" });
    expect(s.strikes[1]).toMatchObject({ attacks: [6, 1, -4], damage: "1d6 P" });
    expect(s.money).toBe(1500 - 600 - 100 - 300 - 100);
  });

  it("applies armor penalties below the Strength threshold", () => {
    const s = buildSheet(make({ ancestry: "elfe", classId: "guerrier", armor: "armure-d-ecailles" }), ix);
    expect(s.speed).toBe(9 - 1.5);
    expect(s.skills.find((k) => k.id === "discretion")?.total).toBe(1 - 2);
    expect(s.skills.find((k) => k.id === "nature")?.total).toBe(0);
  });

  it("applies class specials: thief damage, monk fist, warpriest armor", () => {
    const thief = make({ classId: "roublard", choices: { trafic: ["voleur"] }, keyAttribute: "dex", freeBoosts: ["dex"], weapons: ["rapiere"] });
    expect(buildSheet(thief, ix).strikes[0].damage).toBe("1d6+2 P");
    expect(buildSheet(make({ classId: "moine" }), ix).strikes[0].damage).toBe("1d6 C");
    const priest = (doctrine: string) => buildSheet(make({ classId: "pretre", choices: { doctrine: [doctrine] }, armor: "cotte-de-mailles" }), ix);
    expect(priest("pretre-combattant").ac - priest("pretre-cloitre").ac).toBe(3);
  });

  it("trains a cleric in the favored weapon of their deity", () => {
    const trained = (classId: string, deity: string) => buildSheet(make({ classId, deity, weapons: ["cimeterre"] }), ix).strikes[0].trained;
    expect([trained("pretre", "sarenrae"), trained("pretre", "abadar"), trained("magicien", "sarenrae")]).toEqual([true, false, false]);
    expect(data.deities.filter((d) => d.weapons.some((w) => !w.name)).map((d) => d.id)).toEqual([]);
  });

  it("never puts two boosts of one group on the same attribute", () => {
    const open = parseSlots("libre")[0];
    expect(fitBoosts([["con"], ["wis"], open], [null, null, "con"])).toEqual(["con", "wis", null]);
    expect(fitBoosts([["dex", "wis"], open], ["dex", "dex"])).toEqual(["dex", null]);
  });

  it("replaces a skill granted twice by a free pick", () => {
    const single = skillPlan(make({ classId: "bretteur" }), ix);
    const twice = skillPlan(make({ classId: "bretteur", choices: { style: ["gymnaste"] }, background: "acrobate" }), ix);
    expect(ix.backgrounds.get("acrobate")?.skills).toEqual(["acrobaties"]);
    expect(twice.picks).toBe(single.picks + 1);
  });

  it("drops the choices that no longer fit", () => {
    const wizard = make({ ancestry: "elfe", heritage: "elfe-des-bois", classId: "magicien", cantrips: ["bouclier"] });
    expect(wizard.cantrips).toEqual(["bouclier"]);
    const dwarf = reconcile({ ...wizard, ancestry: "nain", classId: "guerrier" }, ix);
    expect(dwarf).toMatchObject({ heritage: null, cantrips: [], tradition: null });
    expect(visibleSteps(wizard, ix).some((s) => s.id === "spells")).toBe(true);
    expect(visibleSteps(dwarf, ix).some((s) => s.id === "spells")).toBe(false);
  });

  it("says what is missing", () => {
    expect(stepIssues("concept", emptyDraft(), ix)).toHaveLength(1);
    expect(stepIssues("attributes", fighter(), ix)).toEqual([]);
    expect(stepIssues("equipment", fighter({ armor: "cotte-de-mailles", gear: [{ id: "sac-a-dos", quantity: 99 }] }), ix)[0]).toMatch(/dépassez/);
  });
});

describe("saved draft", () => {
  it("reads back what it saved and drops unknown keys", () => {
    const draft = fighter({ lores: ["Bière"], gear: [{ id: "sac-a-dos", quantity: 2 }] });
    const saved = JSON.parse(JSON.stringify({ ...draft, extra: "<script>" }));
    expect(parseDraft(saved)).toEqual(draft);
  });

  it.each([
    ["not an object", "x"],
    ["missing field", { version: 1 }],
    ["unknown version", { ...emptyDraft(), version: 2 }],
    ["wrong type", { ...emptyDraft(), name: 3 }],
    ["text too long", { ...emptyDraft(), name: "a".repeat(61) }],
    ["bad id", { ...emptyDraft(), ancestry: "../nain" }],
    ["bad attribute", { ...emptyDraft(), freeBoosts: ["luck"] }],
    ["negative quantity", { ...emptyDraft(), gear: [{ id: "corde", quantity: -1 }] }],
  ])("refuses the whole draft: %s", (_label, value) => {
    expect(parseDraft(value)).toBeNull();
  });
});

describe("pdf", () => {
  it("is produced for an empty and a full character, whatever the characters typed", async () => {
    const full = fighter({ name: "Zoé 龍 🐉", weapons: ["epee-longue"], notes: `${"mot ".repeat(280)}\n${"x".repeat(70)}`, languages: "Commun, nain" });
    for (const draft of [emptyDraft(), full]) {
      const bytes = await createPdf(buildSheet(draft, ix));
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    }
    expect(pdfFileName(buildSheet(full, ix))).toBe("zoe-niveau-1.pdf");
    expect(pdfFileName(buildSheet(emptyDraft(), ix))).toBe("personnage-niveau-1.pdf");
  });
});

it("formats money", () => {
  expect([formatMoney(1500), formatMoney(1234), formatMoney(0), formatMoney(-50)]).toEqual(["15 po", "12 po 3 pa 4 pc", "0 po", "-5 pa"]);
});
