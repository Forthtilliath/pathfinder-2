/** The archetypes of a character: which dedications they took, and what these give. */
import { type ArchetypeCastingRule, DEDICATIONS, type DedicationRule, FEAT_RANKS } from "./archetype-rules.ts";
import type { Ranks } from "./levels.ts";
import { LIST_LIMITS } from "./draft.ts";
import type { RulesIndex } from "./rules.ts";
import type { ArchetypeChoices, ClassChoice, Draft, Tradition } from "./types.ts";

export const emptyArchetype = (): ArchetypeChoices => ({ option: null, skill: null, tradition: null, cantrips: [], spells: [] });

/** The lowest level of a dedication feat. */
const FIRST_LEVEL = 2;
const SLOTS = ["classFeat", "ancestryFeat", "generalFeat", "skillFeat"] as const;

export interface TakenFeat {
  id: string;
  /** null for the feats added by the player, whose level is not known. */
  level: number | null;
  slot: (typeof SLOTS)[number] | "extra";
}

/** Feats taken above level 1, the added ones last. */
export function takenAbove(d: Draft): TakenFeat[] {
  const found: TakenFeat[] = [];
  for (let level = FIRST_LEVEL; level <= d.level; level++)
    for (const slot of SLOTS) {
      const id = d.levels[level]?.[slot];
      if (id) found.push({ id, level, slot });
    }
  return [...found, ...d.extraFeats.map((id): TakenFeat => ({ id, level: null, slot: "extra" }))];
}

export interface Dedication {
  id: string;
  level: number | null;
  rule: DedicationRule;
  choices: ArchetypeChoices;
}

/** Nobody takes the archetype of their own class. */
export const isOwnDedication = (id: string, classId: string | null): boolean => Object.hasOwn(DEDICATIONS, id) && DEDICATIONS[id].classId === classId;

/** Class dedications taken, each once; never the one of the character's own class. */
export function dedications(d: Draft): Dedication[] {
  if (d.level < FIRST_LEVEL) return [];
  const found = new Map<string, Dedication>();
  for (const { id, level } of takenAbove(d)) {
    const rule = Object.hasOwn(DEDICATIONS, id) ? DEDICATIONS[id] : undefined;
    if (rule && !isOwnDedication(id, d.classId) && !found.has(id)) found.set(id, { id, level, rule, choices: d.archetypes[id] ?? emptyArchetype() });
  }
  return [...found.values()];
}

/** The class option picked with a dedication: a muse, a bloodline… */
export function dedicationOption({ rule, choices }: Dedication, ix: RulesIndex): ClassChoice | undefined {
  const group = ix.classes.get(rule.classId)?.groups.find((g) => g.id === rule.group);
  return group?.options.find((o) => o.id === choices.option);
}

export const dedicationGroup = ({ rule }: Dedication, ix: RulesIndex) => ix.classes.get(rule.classId)?.groups.find((g) => g.id === rule.group);
export const archetypeName = ({ rule }: Dedication, ix: RulesIndex): string => ix.classes.get(rule.classId)?.name ?? "";

export interface DedicationSkills {
  granted: string[];
  /** One of them is to pick; empty when there is no choice. */
  choice: string[];
  picks: number;
}

export function dedicationSkills(ded: Dedication, d: Draft, ix: RulesIndex): DedicationSkills {
  const { rule } = ded;
  const option = dedicationOption(ded, ix);
  const deity = rule.deity ? ix.deities.get(d.deity ?? "")?.skill : undefined;
  return {
    granted: [...(rule.skills ?? []), ...(rule.optionSkills === "all" ? (option?.skills ?? []) : []), ...(deity ? [deity] : [])],
    choice: [...new Set([...(rule.choice ?? []), ...(rule.optionSkills === "choice" ? (option?.skills ?? []) : [])])],
    picks: (rule.picks ?? 0) + (rule.optionSkills === "all" ? (option?.skillPicks ?? 0) : 0),
  };
}

/** Proficiencies raised by the dedications and by a few archetype feats. */
export function raiseArchetypeRanks(d: Draft, ranks: Ranks): void {
  const raise = (gains: Partial<Ranks>) => {
    for (const [key, rank] of Object.entries(gains) as [keyof Ranks, number][]) ranks[key] = Math.max(ranks[key], rank);
  };
  // The best armor rank of the class goes to the armors given by a dedication.
  const best = Math.max(1, ranks.light, ranks.medium, ranks.heavy, d.level >= 13 && ranks.unarmored >= 2 ? 2 : 0);
  const heavy = ranks.light > 0 && ranks.medium > 0;
  for (const ded of dedications(d)) {
    raise(ded.rule.ranks ?? {});
    if (ded.rule.armor) raise({ light: best, medium: best, ...(heavy && { heavy: best }) });
    if (ded.rule.casting) raise({ spellcasting: castingRank(d, ded.rule.casting) });
  }
  for (const { id } of takenAbove(d)) for (const step of FEAT_RANKS[id] ?? []) if (step.level <= d.level) raise(step.ranks);
  if (dedications(d).some((ded) => ded.rule.firearms)) raise({ firearm: ranks.simple });
  if (hasFeat(d, "familiarite-avec-les-armes-a-feu-evoluees")) raise({ advancedFirearm: ranks.martial });
}

const hasFeat = (d: Draft, id: string) => takenAbove(d).some((f) => f.id === id);
const castingRank = (d: Draft, { feats }: ArchetypeCastingRule) => (d.level >= 18 && hasFeat(d, feats.master) ? 3 : d.level >= 12 && hasFeat(d, feats.expert) ? 2 : 1);

/** Levels that open a slot of each rank, with the feat they depend on. */
const SLOT_LEVELS: [level: number, feat: "basic" | "expert" | "master"][] = [
  [4, "basic"],
  [6, "basic"],
  [8, "basic"],
  [12, "expert"],
  [14, "expert"],
  [16, "expert"],
  [18, "master"],
  [20, "master"],
];

/** Slots per day of an archetype, rank 1 first; as many spells are to pick. */
export function archetypeSlots(d: Draft, { feats }: ArchetypeCastingRule): number[] {
  const open = SLOT_LEVELS.map(([level, feat]) => d.level >= level && hasFeat(d, feats[feat]));
  const highest = open.lastIndexOf(true) + 1;
  const more = hasFeat(d, feats.breadth) ? 1 : 0;
  return open.slice(0, highest).map((has, i) => (has ? 1 + (i < highest - 2 ? more : 0) : 0));
}

/** Tradition of the archetype's spells; undefined while the player has not said it. */
export const archetypeTradition = (ded: Dedication, ix: RulesIndex): Tradition | undefined =>
  ded.rule.casting?.tradition ?? dedicationOption(ded, ix)?.tradition ?? ded.choices.tradition ?? undefined;

/** The option is picked but does not say which tradition it follows. */
export const asksTradition = (ded: Dedication, ix: RulesIndex): boolean => {
  const option = dedicationOption(ded, ix);
  return !!ded.rule.casting && !ded.rule.casting.tradition && !!option && !option.tradition;
};

/** Archetypes whose dedication is taken, those that come from no class included. */
export const openArchetypes = (d: Draft, ix: RulesIndex): Set<string> =>
  new Set(takenAbove(d).flatMap(({ id }) => (ix.feats.get(id)?.dedication ? (ix.feats.get(id)?.archetypes ?? []) : [])));

/** Drops the choices that no longer fit; `skills` are those each dedication offers. Dedications of higher levels wait untouched. */
export function fitArchetypes(d: Draft, ix: RulesIndex, skills: Map<string, string[]>): Draft["archetypes"] {
  const later = new Set(Object.entries(d.levels).flatMap(([level, c]) => (Number(level) > d.level ? SLOTS.flatMap((s) => c[s] ?? []) : [])));
  const kept = Object.fromEntries(Object.entries(d.archetypes).filter(([id]) => later.has(id)));
  for (const ded of dedications(d)) {
    if (!Object.hasOwn(d.archetypes, ded.id)) continue;
    const { choices, rule } = ded;
    const option = dedicationOption(ded, ix)?.id ?? null;
    const tradition = asksTradition(ded, ix) ? choices.tradition : null;
    const spellTradition = archetypeTradition(ded, ix);
    const ranks = rule.casting ? archetypeSlots(d, rule.casting).length : 0;
    const castable = (cantrip: boolean) => (id: string) => {
      const spell = ix.spells.get(id);
      return !!spell && !!spellTradition && spell.cantrip === cantrip && (cantrip || spell.rank <= ranks) && spell.traditions.includes(spellTradition);
    };
    kept[ded.id] = {
      option,
      skill: choices.skill && skills.get(ded.id)?.includes(choices.skill) ? choices.skill : null,
      tradition,
      cantrips: [...new Set(choices.cantrips)].filter(castable(true)).slice(0, LIST_LIMITS.archetypeCantrips),
      spells: [...new Set(choices.spells)].filter(castable(false)).slice(0, LIST_LIMITS.archetypeSpells),
    };
  }
  return kept;
}

/** Hit points of the resilience feats: 3 per class feat of the archetype. */
export function resilienceHp(d: Draft, ix: RulesIndex): number {
  const taken = takenAbove(d);
  return Object.values(DEDICATIONS).reduce((total, { classId, resilience }) => {
    if (!resilience || !taken.some((f) => f.id === resilience)) return total;
    const count = taken.filter((f) => f.slot !== "skillFeat" && ix.feats.get(f.id)?.archetypes?.includes(classId)).length;
    return total + 3 * count;
  }, 0);
}
