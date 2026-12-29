/** What each level brings: proficiency ranks, attribute boosts, skill increases, spell slots and experience. */
import type { RankKey } from "../types.ts";
import { CHOICE_RANKS, WEAPON_GROUP_CLASS } from "./class-rules.ts";
import { raiseArchetypeRanks } from "./dedications.ts";
import type { Casting, ClassChoice, ClassLevel, ClassOption, Draft, LevelChoices, RankValue, Save } from "./types.ts";

export const MAX_LEVEL = 20;
export const XP_PER_LEVEL = 1000;
export const LEVEL_BOOSTS = 4;

/** Nothing when untrained, level + 2 per rank otherwise. */
export const proficiency = (rank: number, level: number): number => (rank === 0 ? 0 : level + rank * 2);

export const emptyLevel = (): LevelChoices => ({ classFeat: null, ancestryFeat: null, skillFeat: null, generalFeat: null, skillIncrease: null, boosts: [], save: null });
export const levelChoices = (d: Draft, level: number): LevelChoices => d.levels[level] ?? emptyLevel();

/** The levels gained since level 1, in order. */
export const gainedLevels = (cls: ClassOption | undefined, d: Draft): ClassLevel[] => (cls?.progress ?? []).filter((p) => p.level <= d.level);

/** Adds experience: every 1,000 points give a level and are spent. */
export function addExperience({ level, xp }: { level: number; xp: number }, gained: number): { level: number; xp: number } {
  const total = Math.max(0, xp + gained);
  const levels = Math.min(MAX_LEVEL - level, Math.floor(total / XP_PER_LEVEL));
  return { level: level + levels, xp: Math.min(total - levels * XP_PER_LEVEL, XP_PER_LEVEL - 1) };
}

export type Ranks = Record<RankKey | "favored", number>;

/** Rank of every proficiency at the character's level (skills aside). */
export function classRanks(d: Draft, cls: ClassOption | undefined, chosen: ClassChoice[]): Ranks {
  const ranks: Ranks = {
    perception: cls?.perception ?? 0,
    fortitude: cls?.saves.fortitude ?? 0,
    reflex: cls?.saves.reflex ?? 0,
    will: cls?.saves.will ?? 0,
    unarmed: cls?.attacks.unarmed ?? 0,
    simple: cls?.attacks.simple ?? 0,
    martial: cls?.attacks.martial ?? 0,
    advanced: cls?.attacks.advanced ?? 0,
    firearm: cls?.special.firearm ?? 0,
    advancedFirearm: 0,
    bomb: cls?.special.bomb ?? 0,
    unarmored: cls?.defenses.unarmored ?? 0,
    light: cls?.defenses.light ?? 0,
    medium: cls?.defenses.medium ?? 0,
    heavy: cls?.defenses.heavy ?? 0,
    classDc: cls?.hasClassDc ? 1 : 0,
    spellcasting: cls?.hasSpellDc ? 1 : 0,
    crafting: 0,
    specialization: 0,
    favored: 1,
  };
  const raise = (gains: Partial<Ranks>) => {
    for (const [key, rank] of Object.entries(gains) as [keyof Ranks, number][]) ranks[key] = Math.max(ranks[key], rank);
  };
  for (const level of gainedLevels(cls, d)) {
    raise(level.ranks);
    const save = levelChoices(d, level.level).save;
    if (level.saveRank && save) raise({ [save]: level.saveRank });
  }
  for (const choice of chosen) for (const step of CHOICE_RANKS[choice.id] ?? []) if (step.level <= d.level) raise(step.ranks);
  raiseArchetypeRanks(d, ranks);
  return ranks;
}

/** Rank of the fighter in the weapon group they picked, by category. */
export function groupRank(d: Draft, category: string): RankValue {
  if (d.classId !== WEAPON_GROUP_CLASS || d.level < 5) return 0;
  const advanced = category === "advanced" ? 1 : 0;
  return ((d.level >= 13 ? 4 : 3) - advanced) as RankValue;
}

/** Highest rank a skill can reach through an increase taken at this level. */
export const skillCap = (level: number): RankValue => (level >= 15 ? 4 : level >= 7 ? 3 : 2);

/** Ranks given by the skill increases up to a level, for skills already trained (`base`). */
export function increasedSkills(d: Draft, base: Set<string>, upTo = d.level): Map<string, RankValue> {
  const ranks = new Map<string, RankValue>([...base].map((id) => [id, 1]));
  for (let level = 2; level <= upTo; level++) {
    const id = levelChoices(d, level).skillIncrease;
    if (id) ranks.set(id, ((ranks.get(id) ?? 0) + 1) as RankValue);
  }
  return ranks;
}

/** Saves the monk's paths may raise at a level: any for the first, another one, then one of these two. */
export function saveOptions(d: Draft, level: ClassLevel, cls: ClassOption): Save[] {
  const earlier = cls.progress.filter((p) => p.saveRank && p.level < level.level).flatMap((p) => levelChoices(d, p.level).save ?? []);
  const all: Save[] = ["fortitude", "reflex", "will"];
  return level.saveRank === 4 ? all.filter((s) => earlier.includes(s)) : all.filter((s) => !earlier.includes(s));
}

export const maxSpellRank = (level: number): number => Math.min(10, Math.ceil(level / 2));

/** Spell slots per day, rank 1 first. */
export function spellSlots(casting: Casting, level: number): number[] {
  const top = maxSpellRank(level);
  const { slots } = casting;
  if (casting.bounded) {
    if (level < 3) return [level];
    if (level === 3) return [2, 1];
    // Magus and summoner: two slots of each of their two highest ranks, never rank 10.
    const highest = Math.min(top, 9);
    return Array.from({ length: highest }, (_, i) => (i >= highest - 2 ? 2 : 0));
  }
  return Array.from({ length: top }, (_, i) => {
    if (i + 1 === 10) return 1;
    return i + 1 === top && level % 2 === 1 ? slots : slots + 1;
  });
}

/** Spells to pick for each rank: the slots, less those filled by a class option. */
export const spellsToPick = (casting: Casting, level: number): number[] => spellSlots(casting, level).map((n) => Math.max(0, n - (casting.slots - casting.spells)));
