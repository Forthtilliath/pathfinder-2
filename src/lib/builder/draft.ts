/**
 * The draft saved in the browser. Read back strictly: one unexpected value and
 * the whole draft is refused, so nothing half-valid reaches the page or the PDF.
 */
import { ATTRIBUTES, TRADITIONS, type Attribute, type Draft, type Tradition } from "./types.ts";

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
  favoredWeapon: null,
  gear: [],
  extraFeats: [],
  languages: "",
  appearance: "",
  notes: "",
});

/** Longest text accepted per field, also set as `maxlength` on the inputs. */
export const TEXT_LIMITS = { name: 60, player: 60, concept: 120, classNotes: 300, languages: 200, appearance: 600, notes: 1200, lore: 40 } as const;
export const MAX_QUANTITY = 99;
/** Longest lists accepted. */
export const LIST_LIMITS = { skills: 30, lores: 10, cantrips: 40, spells: 40, weapons: 40, gear: 100, extraFeats: 20 } as const;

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
  favoredWeapon: nullable(isId),
  gear: list(isGear, LIST_LIMITS.gear),
  extraFeats: list(isId, LIST_LIMITS.extraFeats),
  languages: text(TEXT_LIMITS.languages),
  appearance: text(TEXT_LIMITS.appearance),
  notes: text(TEXT_LIMITS.notes),
};

/** The draft, with unknown keys removed, or null when any field is missing or invalid. */
export function parseDraft(value: unknown): Draft | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(SHAPE) as (keyof Draft)[];
  if (!keys.every((k) => SHAPE[k](value[k]))) return null;
  const draft = Object.fromEntries(keys.map((k) => [k, value[k]])) as unknown as Draft;
  return { ...draft, gear: draft.gear.map(({ id, quantity }) => ({ id, quantity })) };
}
