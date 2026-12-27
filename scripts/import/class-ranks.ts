/**
 * Proficiency ranks a class feature gives, read from the structured data of the
 * Foundry system: its proficiency table, then the rules that complete it.
 */
import type { RankKey } from "../../src/lib/types.ts";

type Ranks = Partial<Record<RankKey, number>>;

const DIRECT = new Set<string>(["perception", "fortitude", "reflex", "will", "unarmed", "simple", "martial", "advanced", "unarmored", "light", "medium", "heavy", "spellcasting"]);

const RULE_PATHS: Record<string, RankKey[]> = {
  "proficiencies.attacks.martial": ["martial"],
  "proficiencies.defenses.heavy": ["heavy"],
  "proficiencies.attacks.weapon-base-alchemical-bomb": ["bomb"],
  "proficiencies.attacks.martial-firearms-crossbows": ["firearm"],
  "proficiencies.attacks.advanced-firearms-crossbows": ["advancedFirearm"],
  "skills.crafting": ["crafting"],
};

/** "Greater Weapon Specialization (Barbarian)", "Psychic Weapon Specialization"…; the eidolon's own does not count. */
const SPECIALIZATION = /^(Greater )?(?:Psychic )?Weapon Specialization(?: \(|$)/;

type Predicate = string | { or?: Predicate[]; not?: Predicate };

/** Only the class is known here: a condition on anything else (a feat…) is not met. */
function holds(p: Predicate, classSlug: string): boolean {
  if (typeof p === "string") return p === `class:${classSlug}`;
  if (p.or) return p.or.some((q) => holds(q, classSlug));
  return p.not !== undefined && !holds(p.not, classSlug);
}

interface FeatureDoc {
  name: string;
  system: {
    subfeatures?: { proficiencies?: Record<string, { rank: number }> };
    rules?: { key?: string; path?: string; value?: unknown; predicate?: Predicate[] }[];
  };
}

export function featureRanks(doc: FeatureDoc, classSlug: string): Ranks {
  const ranks: Ranks = {};
  const raise = (key: RankKey, rank: number) => (ranks[key] = Math.max(ranks[key] ?? 0, rank));
  for (const [key, { rank }] of Object.entries(doc.system.subfeatures?.proficiencies ?? {})) {
    if (key === classSlug) raise("classDc", rank);
    else if (DIRECT.has(key)) raise(key as RankKey, rank);
  }
  for (const rule of doc.system.rules ?? []) {
    if (rule.key !== "ActiveEffectLike" || typeof rule.value !== "number") continue;
    const path = /^(?:system\.)?(.+)\.rank$/.exec(rule.path ?? "")?.[1];
    if (!(rule.predicate ?? []).every((p) => holds(p, classSlug))) continue;
    for (const key of RULE_PATHS[path ?? ""] ?? []) raise(key, rule.value);
  }
  const specialization = SPECIALIZATION.exec(doc.name);
  if (specialization) raise("specialization", specialization[1] ? 2 : 1);
  return ranks;
}
