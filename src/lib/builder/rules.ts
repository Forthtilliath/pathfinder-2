/** What the choices made so far allow, and the cleanup of the choices they no longer allow. */
import { LIST_LIMITS } from "./draft.ts";
import { ATTRIBUTES, type Attribute, type BuilderData, type ClassChoice, type ClassOption, type Draft, type Slot, type Tradition } from "./types.ts";

type ById<T> = Map<string, T>;
export type RulesIndex = { [K in keyof BuilderData]: ById<BuilderData[K][number]> };

const byId = <T extends { id: string }>(list: T[]): ById<T> => new Map(list.map((o) => [o.id, o]));

export const indexData = (d: BuilderData): RulesIndex => ({
  ancestries: byId(d.ancestries),
  heritages: byId(d.heritages),
  backgrounds: byId(d.backgrounds),
  classes: byId(d.classes),
  feats: byId(d.feats),
  spells: byId(d.spells),
  items: byId(d.items),
  deities: byId(d.deities),
  skills: byId(d.skills),
});

export const pick = <T>(map: ById<T>, id: string | null): T | undefined => (id === null ? undefined : map.get(id));

export const FREE_BOOSTS = 4;
const OPEN_SLOT: Slot = [...ATTRIBUTES];

export function ancestrySlots(d: Draft, ix: RulesIndex): Slot[] {
  const ancestry = pick(ix.ancestries, d.ancestry);
  if (!ancestry) return [];
  return d.freeAncestryBoosts ? [OPEN_SLOT, OPEN_SLOT] : ancestry.slots;
}

export const backgroundSlots = (d: Draft, ix: RulesIndex): Slot[] => pick(ix.backgrounds, d.background)?.slots ?? [];

/** Fills fixed slots and drops picks that are not allowed; two boosts of one group never go to the same attribute. */
export function fitBoosts(slots: Slot[], picks: (Attribute | null)[]): (Attribute | null)[] {
  const used = new Set(slots.filter((s) => s.length === 1).map((s) => s[0]));
  return slots.map((slot, i) => {
    if (slot.length === 1) return slot[0];
    const choice = picks[i] ?? null;
    if (choice === null || !slot.includes(choice) || used.has(choice)) return null;
    used.add(choice);
    return choice;
  });
}

export function chosenOptions(d: Draft, cls: ClassOption | undefined): ClassChoice[] {
  return (cls?.groups ?? []).flatMap((g) => (d.choices[g.id] ?? []).flatMap((id) => g.options.find((o) => o.id === id) ?? []));
}

export function keyAttributes(cls: ClassOption | undefined, chosen: ClassChoice[]): Attribute[] {
  if (!cls) return [];
  const forced = chosen.find((c) => c.keyAttribute)?.keyAttribute;
  return forced ? [forced] : [...new Set([...cls.keyAttributes, ...chosen.flatMap((c) => c.extraKeyAttribute ?? [])])];
}

/** Attribute modifiers: each boost is +1 at level 1, the flaw is -1. */
export function attributeModifiers(d: Draft, ix: RulesIndex): Record<Attribute, number> {
  const mods: Record<Attribute, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const a of [...d.ancestryBoosts, ...d.backgroundBoosts, d.keyAttribute, ...d.freeBoosts]) if (a) mods[a]++;
  const flaw = pick(ix.ancestries, d.ancestry)?.flaw;
  if (flaw && !d.freeAncestryBoosts) mods[flaw]--;
  return mods;
}

export interface SkillPlan {
  /** Skills given by the background, class, deity…, with where each comes from. */
  granted: Map<string, string>;
  /** Skills the player may still choose freely (Lore included). */
  picks: number;
}

export function skillPlan(d: Draft, ix: RulesIndex): SkillPlan {
  const cls = pick(ix.classes, d.classId);
  const background = pick(ix.backgrounds, d.background);
  const chosen = chosenOptions(d, cls);
  const deity = cls?.needsDeity ? pick(ix.deities, d.deity) : undefined;
  const sources: [string, string[]][] = [
    ["historique", background?.skills ?? []],
    ["classe", [...(cls?.skills ?? []), ...(d.skillChoice ? [d.skillChoice] : [])]],
    ...chosen.map((c): [string, string[]] => [c.name, c.skills]),
    ["divinité", deity?.skill ? [deity.skill] : []],
  ];
  const granted = new Map<string, string>();
  let duplicates = 0;
  for (const [source, ids] of sources) {
    for (const id of ids) {
      if (granted.has(id)) duplicates++;
      else granted.set(id, source);
    }
  }
  const open = (background?.skillPicks ?? 0) + (cls?.skillPicks ?? 0) + chosen.reduce((n, c) => n + c.skillPicks, 0);
  const intelligence = cls ? attributeModifiers(d, ix).int : 0;
  return { granted, picks: Math.max(0, open + duplicates + intelligence) };
}

/** Tradition set by the class or one of its choices; undefined when the player has to say. */
export const givenTradition = (cls: ClassOption | undefined, chosen: ClassChoice[]): Tradition | undefined =>
  cls?.casting ? (cls.casting.tradition ?? chosen.find((c) => c.tradition)?.tradition) : undefined;

export const ancestryFeatIds = (d: Draft, ix: RulesIndex): string[] => [
  ...new Set([...(pick(ix.ancestries, d.ancestry)?.feats ?? []), ...(pick(ix.heritages, d.heritage)?.feats ?? [])]),
];

const keep = (id: string | null, allowed: boolean) => (allowed ? id : null);

/** Run after every change: a choice that no longer fits (another ancestry, another tradition…) is removed. */
export function reconcile(input: Draft, ix: RulesIndex): Draft {
  const d = { ...input };
  d.ancestry = keep(d.ancestry, ix.ancestries.has(d.ancestry ?? ""));
  const heritage = pick(ix.heritages, d.heritage);
  d.heritage = keep(d.heritage, !!d.ancestry && !!heritage && (heritage.ancestry ?? d.ancestry) === d.ancestry);
  d.ancestryFeat = keep(d.ancestryFeat, ancestryFeatIds(d, ix).includes(d.ancestryFeat ?? ""));
  d.background = keep(d.background, ix.backgrounds.has(d.background ?? ""));

  const cls = pick(ix.classes, d.classId);
  if (!cls) d.classId = null;
  d.choices = Object.fromEntries(
    (cls?.groups ?? []).map((g) => [g.id, (d.choices[g.id] ?? []).filter((id) => g.options.some((o) => o.id === id)).slice(0, g.pick)]),
  );
  const chosen = chosenOptions(d, cls);
  d.classFeat = keep(d.classFeat, !!cls?.hasClassFeat && cls.feats.includes(d.classFeat ?? ""));
  d.skillChoice = keep(d.skillChoice, !!cls?.skillChoice?.includes(d.skillChoice ?? ""));
  d.deity = keep(d.deity, ix.deities.has(d.deity ?? ""));

  d.ancestryBoosts = fitBoosts(ancestrySlots(d, ix), d.ancestryBoosts);
  d.backgroundBoosts = fitBoosts(backgroundSlots(d, ix), d.backgroundBoosts);
  const keys = keyAttributes(cls, chosen);
  d.keyAttribute = keys.length === 1 ? keys[0] : d.keyAttribute && keys.includes(d.keyAttribute) ? d.keyAttribute : null;
  d.freeBoosts = [...new Set(d.freeBoosts)].slice(0, FREE_BOOSTS);

  const { granted } = skillPlan(d, ix);
  d.skills = [...new Set(d.skills)].filter((id) => ix.skills.has(id) && !granted.has(id));

  d.tradition = cls?.casting ? (givenTradition(cls, chosen) ?? d.tradition) : null;
  const castable = (cantrip: boolean) => (id: string) => {
    const spell = ix.spells.get(id);
    return !!spell && spell.cantrip === cantrip && !!d.tradition && spell.traditions.includes(d.tradition);
  };
  d.cantrips = [...new Set(d.cantrips)].filter(castable(true)).slice(0, LIST_LIMITS.cantrips);
  d.spells = [...new Set(d.spells)].filter(castable(false)).slice(0, LIST_LIMITS.spells);

  const isKind = (id: string | null, kind: string) => pick(ix.items, id)?.kind === kind;
  d.armor = keep(d.armor, isKind(d.armor, "armor"));
  d.shield = keep(d.shield, isKind(d.shield, "shield"));
  d.weapons = [...new Set(d.weapons)].filter((id) => isKind(id, "weapon")).slice(0, LIST_LIMITS.weapons);
  d.gear = d.gear.filter((g) => isKind(g.id, "gear") && g.quantity > 0).slice(0, LIST_LIMITS.gear);
  d.extraFeats = [...new Set(d.extraFeats)].filter((id) => ix.feats.has(id)).slice(0, LIST_LIMITS.extraFeats);
  return d;
}

/** Weapons a cleric is trained in thanks to their deity. */
export const favoredWeapons = (d: Draft, ix: RulesIndex) => (d.classId === "pretre" ? (pick(ix.deities, d.deity)?.weapons ?? []) : []);
