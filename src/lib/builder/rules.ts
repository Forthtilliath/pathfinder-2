/** What the choices made so far allow, and the cleanup of the choices they no longer allow. */
import { archetypeName, dedications, dedicationSkills, fitArchetypes, isOwnDedication, takenAbove } from "./dedications.ts";
import { LIST_LIMITS } from "./draft.ts";
import { groupRank, increasedSkills, LEVEL_BOOSTS, levelChoices, maxSpellRank, saveOptions, skillCap } from "./levels.ts";
import { ATTRIBUTES, type Attribute, type BuilderData, type ClassChoice, type ClassLevel, type ClassOption, type Draft, type FeatOption, type Gifts, type LevelChoices, type LevelData, type Slot, type Tradition } from "./types.ts";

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

/** The level 1 data completed with the feats and spells of the next levels. */
export function withLevels(d: BuilderData, more: LevelData): BuilderData {
  const add = <T extends { id: string; feats: string[] }>(list: T[], extra: Record<string, string[]>) => list.map((o) => ({ ...o, feats: [...o.feats, ...(extra[o.id] ?? [])] }));
  return {
    ...d,
    classes: add(d.classes, more.classFeats),
    ancestries: add(d.ancestries, more.ancestryFeats),
    heritages: add(d.heritages, more.heritageFeats),
    feats: [...d.feats, ...more.feats],
    spells: [...d.spells, ...more.spells],
  };
}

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

/** Attribute modifiers: a boost is +1, or half of it from +4 up; the flaw is -1. */
export function attributeModifiers(d: Draft, ix: RulesIndex): Record<Attribute, number> {
  const mods: Record<Attribute, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const a of [...d.ancestryBoosts, ...d.backgroundBoosts, d.keyAttribute, ...d.freeBoosts]) if (a) mods[a]++;
  const flaw = pick(ix.ancestries, d.ancestry)?.flaw;
  if (flaw && !d.freeAncestryBoosts) mods[flaw]--;
  for (let level = 2; level <= d.level; level++) for (const a of levelChoices(d, level).boosts) mods[a] += mods[a] >= 4 ? 0.5 : 1;
  for (const a of ATTRIBUTES) mods[a] = Math.floor(mods[a]);
  return mods;
}

export interface SkillPlan {
  /** Skills given by the background, class, deity…, with where each comes from. */
  granted: Map<string, string>;
  /** Skills the player may still choose freely (Lore included). */
  picks: number;
  /** Skills each dedication lets the player choose one from, by feat; none when all are already given. */
  choices: Map<string, string[]>;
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
  const give = (source: string, ids: string[]) => {
    for (const id of ids) {
      if (granted.has(id)) duplicates++;
      else granted.set(id, source);
    }
  };
  for (const [source, ids] of sources) give(source, ids);
  const choices = new Map<string, string[]>();
  let archetypePicks = 0;
  for (const ded of dedications(d)) {
    const skills = dedicationSkills(ded, d, ix);
    const source = `archétype ${archetypeName(ded, ix)}`;
    archetypePicks += skills.picks;
    give(source, skills.granted);
    if (!skills.choice.length) continue;
    const offered = skills.choice.filter((id) => !granted.has(id));
    if (!offered.length) duplicates++;
    else {
      choices.set(ded.id, offered);
      if (ded.choices.skill && offered.includes(ded.choices.skill)) give(source, [ded.choices.skill]);
    }
  }
  const open = (background?.skillPicks ?? 0) + (cls?.skillPicks ?? 0) + chosen.reduce((n, c) => n + c.skillPicks, 0) + archetypePicks;
  const intelligence = cls ? attributeModifiers(d, ix).int : 0;
  return { granted, picks: Math.max(0, open + duplicates + intelligence), choices };
}

/** Tradition set by the class or one of its choices; undefined when the player has to say. */
export const givenTradition = (cls: ClassOption | undefined, chosen: ClassChoice[]): Tradition | undefined =>
  cls?.casting ? (cls.casting.tradition ?? chosen.find((c) => c.tradition)?.tradition) : undefined;

/** Spells the class choices give at this level, rank 0 for cantrips. */
export const givenSpells = (d: Draft, chosen: ClassChoice[], rank: number): string[] => [
  ...new Set(chosen.flatMap((c) => c.spells ?? []).flatMap((s) => (s.rank === rank && rank <= maxSpellRank(d.level) ? [s.name] : []))),
];

export const ancestryFeatIds = (d: Draft, ix: RulesIndex): string[] => [
  ...new Set([...(pick(ix.ancestries, d.ancestry)?.feats ?? []), ...(pick(ix.heritages, d.heritage)?.feats ?? [])]),
];

/** Skills trained by any means, before the increases. */
export const trainedSkills = (d: Draft, ix: RulesIndex): Set<string> => new Set([...skillPlan(d, ix).granted.keys(), ...d.skills]);

/** Skills an increase taken at this level may raise. */
export function increasable(d: Draft, ix: RulesIndex, level: number): string[] {
  const ranks = increasedSkills(d, trainedSkills(d, ix), level - 1);
  return [...ix.skills.keys()].filter((id) => (ranks.get(id) ?? 0) < skillCap(level));
}

export type FeatSlot = "classFeat" | "ancestryFeat" | "skillFeat" | "generalFeat";

/** Whether a feat fits a slot of this level. Prerequisites are shown, not checked. */
export function featFits(slot: FeatSlot, feat: FeatOption | undefined, level: number, cls: ClassOption, ancestryFeats: Set<string>): boolean {
  if (!feat || feat.level > level) return false;
  if (slot === "ancestryFeat") return ancestryFeats.has(feat.id);
  if (slot === "skillFeat") return feat.category === "Compétence";
  if (slot === "generalFeat") return feat.category === "Général" || feat.category === "Compétence";
  if (feat.category !== "Archétype") return cls.feats.includes(feat.id);
  return !isOwnDedication(feat.id, cls.id);
}

const FEAT_SLOTS: FeatSlot[] = ["ancestryFeat", "classFeat", "generalFeat", "skillFeat"];

/** Feats given by the heritage and the class, with where they come from. */
export function givenFeats(d: Draft, ix: RulesIndex): { id: string; name: string; source: string }[] {
  const found = new Map<string, { id: string; name: string; source: string }>();
  for (const from of giftSources(d, ix)) for (const f of from.gifts?.feats ?? []) if (f.level <= d.level && !found.has(f.id)) found.set(f.id, { id: f.id, name: f.name, source: from.name });
  return [...found.values()];
}

/** Choices that let the player pick a feat on top of the normal ones. */
export const openFeats = (d: Draft, ix: RulesIndex): { count: number; source: string }[] => giftSources(d, ix).flatMap((s) => (s.gifts?.open ? [{ count: s.gifts.open, source: s.name }] : []));

const giftSources = (d: Draft, ix: RulesIndex) => {
  const cls = pick(ix.classes, d.classId);
  const own = [pick(ix.heritages, d.heritage), cls, ...chosenOptions(d, cls)].filter((s) => !!s);
  return [...own.map(({ name, gifts }) => ({ name, gifts })), ...archetypeGifts(d, ix)];
};

/** Feats given by the dedications, and those opened by feats such as "Manœuvre basique". */
function archetypeGifts(d: Draft, ix: RulesIndex): { name: string; gifts: Gifts }[] {
  const given = dedications(d).map(({ id, rule }) => ({
    name: ix.feats.get(id)?.name ?? "",
    gifts: { feats: (rule.feats ?? []).flatMap((f) => ix.feats.get(f) ?? []).map(({ id, name }) => ({ id, name, level: 1 })), open: rule.openFeats ?? 0 },
  }));
  const opened = takenAbove(d).flatMap(({ id }) => {
    const feat = ix.feats.get(id);
    return feat?.opens ? [{ name: feat.name, gifts: { feats: [], open: feat.opens } }] : [];
  });
  return [...given, ...opened];
}

/** Feats the player may add beyond those of the levels. */
export const extraFeatLimit = (d: Draft, ix: RulesIndex): number => openFeats(d, ix).reduce((n, o) => n + o.count, 0) + (d.bonusFeats ?? 0);

/** Feats the character has outside the slots of the levels gained. */
const startingFeats = (d: Draft, ix: RulesIndex) => [d.ancestryFeat, d.classFeat, pick(ix.backgrounds, d.background)?.feat, ...givenFeats(d, ix).map((f) => f.id)].filter((id) => !!id) as string[];

/** Feats this slot cannot take: already chosen elsewhere, and not allowed twice. */
export function takenFeats(d: Draft, ix: RulesIndex, level: number, slot: FeatSlot): Set<string> {
  const taken = startingFeats(d, ix);
  for (let l = 2; l <= d.level; l++) for (const s of FEAT_SLOTS) if (l !== level || s !== slot) taken.push(...[levelChoices(d, l)[s] ?? []].flat());
  return new Set(taken.filter((id) => !ix.feats.get(id)?.repeatable));
}

function reconcileLevel(d: Draft, ix: RulesIndex, cls: ClassOption, gains: ClassLevel, ancestryFeats: Set<string>, taken: Set<string>): LevelChoices {
  const { level } = gains;
  const c = levelChoices(d, level);
  const feat = (slot: FeatSlot) => {
    const option = pick(ix.feats, c[slot]);
    if (!option || !gains[slot] || !featFits(slot, option, level, cls, ancestryFeats) || (taken.has(option.id) && !option.repeatable)) return null;
    taken.add(option.id);
    return option.id;
  };
  return {
    classFeat: feat("classFeat"),
    ancestryFeat: feat("ancestryFeat"),
    generalFeat: feat("generalFeat"),
    skillFeat: feat("skillFeat"),
    skillIncrease: keep(c.skillIncrease, gains.skillIncrease && increasable(d, ix, level).includes(c.skillIncrease ?? "")),
    boosts: gains.boosts ? [...new Set(c.boosts)].slice(0, LEVEL_BOOSTS) : [],
    save: gains.saveRank && c.save && saveOptions(d, gains, cls).includes(c.save) ? c.save : null,
  };
}

const keep = (id: string | null, allowed: boolean) => (allowed ? id : null);

/** Run after every change: a choice that no longer fits (another ancestry, another tradition…) is removed. */
export function reconcile(input: Draft, ix: RulesIndex): Draft {
  const d = { ...input };
  d.ancestry = keep(d.ancestry, ix.ancestries.has(d.ancestry ?? ""));
  const heritage = pick(ix.heritages, d.heritage);
  d.heritage = keep(d.heritage, !!d.ancestry && !!heritage && (heritage.ancestry ?? d.ancestry) === d.ancestry);
  d.ancestryFeat = keep(d.ancestryFeat, ancestryFeatIds(d, ix).includes(d.ancestryFeat ?? "") && ix.feats.get(d.ancestryFeat ?? "")?.level === 1);
  d.background = keep(d.background, ix.backgrounds.has(d.background ?? ""));

  const cls = pick(ix.classes, d.classId);
  if (!cls) d.classId = null;
  d.choices = Object.fromEntries(
    (cls?.groups ?? []).map((g) => [g.id, (d.choices[g.id] ?? []).filter((id) => g.options.some((o) => o.id === id)).slice(0, g.pick)]),
  );
  const chosen = chosenOptions(d, cls);
  d.classFeat = keep(d.classFeat, !!cls?.hasClassFeat && cls.feats.includes(d.classFeat ?? "") && ix.feats.get(d.classFeat ?? "")?.level === 1);
  d.skillChoice = keep(d.skillChoice, !!cls?.skillChoice?.includes(d.skillChoice ?? ""));
  d.deity = keep(d.deity, ix.deities.has(d.deity ?? ""));

  d.ancestryBoosts = fitBoosts(ancestrySlots(d, ix), d.ancestryBoosts);
  d.backgroundBoosts = fitBoosts(backgroundSlots(d, ix), d.backgroundBoosts);
  const keys = keyAttributes(cls, chosen);
  d.keyAttribute = keys.length === 1 ? keys[0] : d.keyAttribute && keys.includes(d.keyAttribute) ? d.keyAttribute : null;
  d.freeBoosts = [...new Set(d.freeBoosts)].slice(0, FREE_BOOSTS);

  const { granted, choices } = skillPlan(d, ix);
  d.skills = [...new Set(d.skills)].filter((id) => ix.skills.has(id) && !granted.has(id));

  d.archetypes = fitArchetypes(d, ix, choices);

  // Level by level: each one depends on the choices kept before it. Levels above the current one wait untouched.
  const openFeats = new Set(ancestryFeatIds(d, ix));
  const taken = new Set(startingFeats(d, ix));
  d.levels = { ...d.levels };
  if (cls) for (const gains of cls.progress) if (gains.level <= d.level) d.levels[gains.level] = reconcileLevel(d, ix, cls, gains, openFeats, taken);
  d.weaponGroup = groupRank(d, "simple") ? d.weaponGroup : null;

  d.tradition = cls?.casting ? (givenTradition(cls, chosen) ?? d.tradition) : null;
  const castable = (cantrip: boolean) => (id: string) => {
    const spell = ix.spells.get(id);
    return !!spell && spell.cantrip === cantrip && (cantrip || spell.rank <= maxSpellRank(d.level)) && !!d.tradition && spell.traditions.includes(d.tradition);
  };
  d.cantrips = [...new Set(d.cantrips)].filter(castable(true)).slice(0, LIST_LIMITS.cantrips);
  d.spells = [...new Set(d.spells)].filter(castable(false)).slice(0, LIST_LIMITS.spells);

  d.extraSpells = cls?.casting ? [...new Set(d.extraSpells)].filter((id) => (ix.spells.get(id)?.rank ?? 99) <= maxSpellRank(d.level)).slice(0, LIST_LIMITS.extraSpells) : [];

  const isKind = (id: string | null, kind: string) => pick(ix.items, id)?.kind === kind;
  d.armor = keep(d.armor, isKind(d.armor, "armor"));
  d.shield = keep(d.shield, isKind(d.shield, "shield"));
  d.weapons = [...new Set(d.weapons)].filter((id) => isKind(id, "weapon")).slice(0, LIST_LIMITS.weapons);
  d.gear = d.gear.filter((g) => isKind(g.id, "gear") && g.quantity > 0).slice(0, LIST_LIMITS.gear);
  d.extraFeats = [...new Set(d.extraFeats)].filter((id) => ix.feats.has(id) && !isOwnDedication(id, d.classId) && (!taken.has(id) || ix.feats.get(id)?.repeatable)).slice(0, LIST_LIMITS.extraFeats);
  return d;
}

/** Weapons a cleric is trained in thanks to their deity. */
export const favoredWeapons = (d: Draft, ix: RulesIndex) => (d.classId === "pretre" ? (pick(ix.deities, d.deity)?.weapons ?? []) : []);
