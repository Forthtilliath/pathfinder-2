/**
 * The draft saved in the browser. Read back strictly: one unexpected value and
 * the whole draft is refused, so nothing half-valid reaches the page or the PDF.
 */
import { ATTRIBUTES, RUNES, TRADITIONS, type ArchetypeChoices, type Attribute, type Draft, type LevelChoices, type Tradition } from "./types.ts";

/** Fields added after the first version: a draft saved before them is a level 1 character. */
const addedFields = (): Pick<Draft, "bonusFeats" | "extraSpells" | "level" | "xp" | "levels" | "archetypes" | "weaponGroup" | "runes" | "earned" | "journal"> => ({
  bonusFeats: null,
  extraSpells: [],
  level: 1,
  xp: 0,
  levels: {},
  archetypes: {},
  weaponGroup: null,
  runes: { attack: 0, striking: 0, armor: 0, resilient: 0 },
  earned: 0,
  journal: {},
});

export const emptyDraft = (): Draft => ({
  version: 1,
  name: "",
  player: "",
  concept: "",
  ancestry: null,
  heritage: null,
  ancestryFeat: null,
  background: null,
  classId: null,
  choices: {},
  classFeat: null,
  classNotes: "",
  deity: null,
  freeAncestryBoosts: false,
  ancestryBoosts: [],
  backgroundBoosts: [],
  keyAttribute: null,
  freeBoosts: [],
  skillChoice: null,
  skills: [],
  lores: [],
  tradition: null,
  cantrips: [],
  spells: [],
  armor: null,
  shield: null,
  weapons: [],
  gear: [],
  extraFeats: [],
  ...addedFields(),
  languages: "",
  appearance: "",
  notes: "",
});

/** Longest text accepted per field, also set as `maxlength` on the inputs. */
export const TEXT_LIMITS = { name: 60, player: 60, concept: 120, classNotes: 300, languages: 200, appearance: 600, notes: 1200, lore: 40, journal: 1000 } as const;
export const MAX_QUANTITY = 99;
export const MAX_BONUS_FEATS = 10;
export const MAX_EARNED = 1_000_000;
/** Longest lists accepted. */
export const LIST_LIMITS = { skills: 30, lores: 10, cantrips: 40, spells: 120, weapons: 40, gear: 100, extraFeats: 20, extraSpells: 40, archetypes: 30, archetypeCantrips: 10, archetypeSpells: 30 } as const;

type Check<T> = (v: unknown) => v is T;

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isId: Check<string> = (v): v is string => typeof v === "string" && v.length <= 100 && ID.test(v);
const isAttribute: Check<Attribute> = (v): v is Attribute => ATTRIBUTES.includes(v as Attribute);
const isTradition: Check<Tradition> = (v): v is Tradition => TRADITIONS.includes(v as Tradition);
const isBoolean: Check<boolean> = (v): v is boolean => typeof v === "boolean";
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (max: number): Check<string> => (v): v is string => typeof v === "string" && v.length <= max;
const nullable =
  <T>(check: Check<T>): Check<T | null> =>
  (v): v is T | null =>
    v === null || check(v);
const list =
  <T>(check: Check<T>, max: number): Check<T[]> =>
  (v): v is T[] =>
    Array.isArray(v) && v.length <= max && v.every(check);
const isGear: Check<{ id: string; quantity: number }> = (v): v is { id: string; quantity: number } =>
  isRecord(v) && isId(v.id) && Number.isInteger(v.quantity) && (v.quantity as number) >= 1 && (v.quantity as number) <= MAX_QUANTITY;
const integer =
  (min: number, max: number): Check<number> =>
  (v): v is number =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isSave = (v: unknown) => v === "fortitude" || v === "reflex" || v === "will";
const isLevel: Check<LevelChoices> = (v): v is LevelChoices =>
  isRecord(v) &&
  [v.classFeat, v.ancestryFeat, v.skillFeat, v.generalFeat, v.skillIncrease].every(nullable(isId)) &&
  list(isAttribute, 4)(v.boosts) &&
  (v.save === null || isSave(v.save));
const isLevels: Check<Draft["levels"]> = (v): v is Draft["levels"] => isRecord(v) && Object.entries(v).every(([k, l]) => /^([2-9]|1\d|20)$/.test(k) && isLevel(l));
const isArchetype: Check<ArchetypeChoices> = (v): v is ArchetypeChoices =>
  isRecord(v) &&
  nullable(isId)(v.option) &&
  nullable(isId)(v.skill) &&
  nullable(isTradition)(v.tradition) &&
  list(isId, LIST_LIMITS.archetypeCantrips)(v.cantrips) &&
  list(isId, LIST_LIMITS.archetypeSpells)(v.spells);
const isArchetypes: Check<Draft["archetypes"]> = (v): v is Draft["archetypes"] =>
  isRecord(v) && Object.keys(v).length <= LIST_LIMITS.archetypes && Object.entries(v).every(([k, a]) => isId(k) && isArchetype(a));
const isJournal: Check<Draft["journal"]> = (v): v is Draft["journal"] => isRecord(v) && Object.entries(v).every(([k, t]) => /^([1-9]|1\d|20)$/.test(k) && text(TEXT_LIMITS.journal)(t));
const isRunes: Check<Draft["runes"]> = (v): v is Draft["runes"] => isRecord(v) && RUNES.every((r) => integer(0, 3)(v[r]));
const isChoices: Check<Record<string, string[]>> = (v): v is Record<string, string[]> =>
  isRecord(v) && Object.keys(v).length <= 5 && Object.entries(v).every(([k, ids]) => isId(k) && list(isId, 5)(ids));

const SHAPE: { [K in keyof Draft]: Check<Draft[K]> } = {
  version: (v): v is 1 => v === 1,
  name: text(TEXT_LIMITS.name),
  player: text(TEXT_LIMITS.player),
  concept: text(TEXT_LIMITS.concept),
  ancestry: nullable(isId),
  heritage: nullable(isId),
  ancestryFeat: nullable(isId),
  background: nullable(isId),
  classId: nullable(isId),
  choices: isChoices,
  classFeat: nullable(isId),
  classNotes: text(TEXT_LIMITS.classNotes),
  deity: nullable(isId),
  freeAncestryBoosts: isBoolean,
  ancestryBoosts: list(nullable(isAttribute), 6),
  backgroundBoosts: list(nullable(isAttribute), 6),
  keyAttribute: nullable(isAttribute),
  freeBoosts: list(isAttribute, 6),
  skillChoice: nullable(isId),
  skills: list(isId, LIST_LIMITS.skills),
  lores: list(text(TEXT_LIMITS.lore), LIST_LIMITS.lores),
  tradition: nullable(isTradition),
  cantrips: list(isId, LIST_LIMITS.cantrips),
  spells: list(isId, LIST_LIMITS.spells),
  armor: nullable(isId),
  shield: nullable(isId),
  weapons: list(isId, LIST_LIMITS.weapons),
  gear: list(isGear, LIST_LIMITS.gear),
  extraFeats: list(isId, LIST_LIMITS.extraFeats),
  bonusFeats: nullable((v): v is number => integer(0, MAX_BONUS_FEATS)(v)),
  extraSpells: list(isId, LIST_LIMITS.extraSpells),
  level: integer(1, 20),
  xp: integer(0, 999),
  levels: isLevels,
  archetypes: isArchetypes,
  weaponGroup: nullable(text(40)),
  runes: isRunes,
  earned: integer(0, MAX_EARNED),
  languages: text(TEXT_LIMITS.languages),
  appearance: text(TEXT_LIMITS.appearance),
  notes: text(TEXT_LIMITS.notes),
  journal: isJournal,
};

/** The draft, with unknown keys removed, or null when any field is missing or invalid. */
export function parseDraft(input: unknown): Draft | null {
  if (!isRecord(input)) return null;
  const value: Record<string, unknown> = { ...addedFields(), ...input };
  const keys = Object.keys(SHAPE) as (keyof Draft)[];
  if (!keys.every((k) => SHAPE[k](value[k]))) return null;
  const draft = Object.fromEntries(keys.map((k) => [k, value[k]])) as unknown as Draft;
  return {
    ...draft,
    gear: draft.gear.map(({ id, quantity }) => ({ id, quantity })),
    levels: Object.fromEntries(
      Object.entries(draft.levels).map(([k, { classFeat, ancestryFeat, skillFeat, generalFeat, skillIncrease, boosts, save }]) => [
        k,
        { classFeat, ancestryFeat, skillFeat, generalFeat, skillIncrease, boosts, save },
      ]),
    ),
    archetypes: Object.fromEntries(Object.entries(draft.archetypes).map(([k, { option, skill, tradition, cantrips, spells }]) => [k, { option, skill, tradition, cantrips, spells }])),
    journal: { ...draft.journal },
    runes: Object.fromEntries(RUNES.map((r) => [r, draft.runes[r]])) as Draft["runes"],
  };
}
