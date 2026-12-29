/**
 * The character level by level: what each level gave, what the player took, and
 * what comes next. Computed again from today's choices, so a spell or a feat
 * replaced since then is not in it.
 */
import { archetypeLines } from "./archetype-sheet.ts";
import { ATTRIBUTE_NAMES, signed } from "./attributes.ts";
import { archetypeName, archetypeSlots, type Dedication, dedications } from "./dedications.ts";
import { classRanks, groupRank, increasedSkills, LEVEL_BOOSTS, levelChoices, MAX_LEVEL, type Ranks, spellSlots, spellsToPick } from "./levels.ts";
import { chosenOptions, extraFeatLimit, givenFeats, givenSpells, pick, reconcile, type RulesIndex, skillPlan, trainedSkills } from "./rules.ts";
import { buildSheet, RANK_NAMES, SAVE_NAMES, type Sheet } from "./sheet.ts";
import { FEAT_SLOT_TITLES } from "./steps.ts";
import type { ClassLevel, ClassOption, Draft, FeatOption, RankValue } from "./types.ts";

export interface LevelEntry {
  title: string;
  /** What was taken or received at this level. */
  names: string[];
  /** What is still to choose there. */
  missing: number;
}

export interface LevelStep {
  level: number;
  /** Numbers that change: hit points, attributes, proficiencies, spell slots. */
  gains: string[];
  features: { name: string; path?: string }[];
  entries: LevelEntry[];
}

interface Snapshot {
  d: Draft;
  sheet: Sheet;
  ranks: Ranks;
}

const RANK_LABELS: [string, (keyof Ranks)[]][] = [
  ["Perception", ["perception"]],
  [SAVE_NAMES.fortitude, ["fortitude"]],
  [SAVE_NAMES.reflex, ["reflex"]],
  [SAVE_NAMES.will, ["will"]],
  ["Attaques", ["unarmed", "simple", "martial"]],
  ["Défense", ["unarmored", "light", "medium", "heavy"]],
  ["DD de classe", ["classDc"]],
  ["Incantation", ["spellcasting"]],
];

/** The level where a spell rank opens. */
const rankLevel = (rank: number) => Math.max(1, rank * 2 - 1);
const best = (ranks: Ranks, keys: (keyof Ranks)[]) => Math.max(...keys.map((k) => ranks[k]));

function snapshot(draft: Draft, ix: RulesIndex, cls: ClassOption, level: number): Snapshot {
  const d = reconcile({ ...draft, level }, ix);
  return { d, sheet: buildSheet(d, ix), ranks: classRanks(d, cls, chosenOptions(d, cls)) };
}

function gainsAt(now: Snapshot, before: Snapshot | undefined, cls: ClassOption): string[] {
  const { d, sheet } = now;
  const gains: string[] = [];
  if (sheet.hp !== null) gains.push(before ? `+${sheet.hp - (before.sheet.hp ?? 0)} points de vie` : `${sheet.hp} points de vie`);
  for (const [i, { id, mod }] of sheet.attributes.entries()) if (mod !== (before?.sheet.attributes[i].mod ?? 0)) gains.push(`${ATTRIBUTE_NAMES[id]} ${signed(mod)}`);
  if (before)
    for (const [label, keys] of RANK_LABELS) {
      const rank = best(now.ranks, keys);
      if (rank > best(before.ranks, keys)) gains.push(`${label} : ${RANK_NAMES[rank as RankValue].toLowerCase()}`);
    }
  if (cls.casting) {
    const earlier = before ? spellSlots(cls.casting, before.d.level) : [];
    for (const [i, slots] of spellSlots(cls.casting, d.level).entries()) if (slots > (earlier[i] ?? 0)) gains.push(`Sorts de rang ${i + 1} : ${slots} par jour`);
  }
  return gains;
}

const entry = (title: string, picked: (string | null | undefined)[], count: number): LevelEntry => {
  const names = picked.filter((name) => !!name) as string[];
  return { title, names, missing: Math.max(0, count - names.length) };
};

/** The choices of level 1 that no later level changes. */
function startEntries({ d, sheet }: Snapshot, ix: RulesIndex, cls: ClassOption): LevelEntry[] {
  const feat = (id: string | null) => pick(ix.feats, id)?.name;
  return [
    entry("Origines", [sheet.ancestry, sheet.heritage, sheet.background], 3),
    ...cls.groups.map((g) => ({ ...entry(g.title, [sheet.choices.find((c) => c.title === g.title)?.value], 0), missing: g.pick - (d.choices[g.id]?.length ?? 0) })),
    entry("Don ancestral", [feat(d.ancestryFeat)], 1),
    entry("Don de classe", [feat(d.classFeat)], cls.hasClassFeat ? 1 : 0),
    entry("Compétences reçues", [...skillPlan(d, ix).granted.keys()].map((id) => ix.skills.get(id)?.name), 0),
    entry("Tours de magie", sheet.spells?.cantrips ?? [], cls.casting?.cantrips ?? 0),
  ];
}

/** Archetypes and skills that a dedication brings at this level. */
function archetypeEntries(now: Snapshot, before: Snapshot, ix: RulesIndex): LevelEntry[] {
  const earlier = new Set(archetypeLines(before.d, ix));
  const trained = skillPlan(before.d, ix).granted;
  return [
    entry("Archétype", archetypeLines(now.d, ix).filter((line) => !earlier.has(line)), 0),
    entry("Compétences reçues", [...skillPlan(now.d, ix).granted.keys()].map((id) => (trained.has(id) ? null : ix.skills.get(id)?.name)), 0),
  ];
}

/** Cantrips then spells of each rank an archetype holds. */
const archetypeCounts = (ded: Dedication | undefined, d: Draft): number[] => (ded?.rule.casting ? [ded.rule.casting.cantrips, ...archetypeSlots(d, ded.rule.casting)] : []);

/** The choices opened by one level above the first. */
function levelEntries({ d }: Snapshot, ix: RulesIndex, gains: ClassLevel): LevelEntry[] {
  const { level } = gains;
  const c = levelChoices(d, level);
  const skill = c.skillIncrease && `${ix.skills.get(c.skillIncrease)?.name} (${RANK_NAMES[increasedSkills(d, trainedSkills(d, ix), level).get(c.skillIncrease) ?? 0].toLowerCase()})`;
  return [
    entry("Primes d'attributs", c.boosts.map((a) => ATTRIBUTE_NAMES[a]), gains.boosts ? LEVEL_BOOSTS : 0),
    ...FEAT_SLOT_TITLES.map(({ slot, title }) => entry(title, [pick(ix.feats, c[slot])?.name], gains[slot] ? 1 : 0)),
    entry("Amélioration de compétence", [skill], gains.skillIncrease ? 1 : 0),
    entry("Jet de sauvegarde", [c.save && SAVE_NAMES[c.save]], gains.saveRank ? 1 : 0),
    entry("Groupe d'armes", level === 5 ? [d.weaponGroup] : [], level === 5 && groupRank(d, "simple") ? 1 : 0),
  ];
}

/** The level where each added feat was taken: that of the choice that opened it, never below the level of the feat. */
function extraFeatLevels(feats: FeatOption[], draft: Draft, ix: RulesIndex): number[] {
  const slots: number[] = [];
  for (let level = 1; level <= draft.level; level++) while (slots.length < extraFeatLimit(reconcile({ ...draft, level }, ix), ix)) slots.push(level);
  return feats.map((f, i) => Math.max(1, f.level, slots[i] ?? 1));
}

/** Every level, from 1 to 20; none without a class. */
export function progression(draft: Draft, ix: RulesIndex): LevelStep[] {
  const cls = pick(ix.classes, draft.classId);
  if (!cls) return [];
  /**
   * Skills and spells are single lists in the draft: each level takes as many as
   * it opens, in the order they were chosen, and the current one takes the rest.
   */
  const share = (title: string, list: string[], level: number, earlier: number, now: number): LevelEntry => {
    if (level > draft.level) return { title, names: [], missing: Math.max(0, now - Math.max(earlier, list.length)) };
    const isCurrent = level === draft.level;
    return { title, names: list.slice(earlier, isCurrent ? undefined : Math.max(earlier, now)), missing: isCurrent ? Math.max(0, now - list.length) : 0 };
  };
  const skills = [...draft.skills.map((id) => ix.skills.get(id)?.name ?? ""), ...draft.lores.map((l) => l.trim())].filter(Boolean);
  const spells = draft.spells.flatMap((id) => ix.spells.get(id) ?? []);
  const extraSpells = draft.extraSpells.flatMap((id) => ix.spells.get(id) ?? []);
  const extraFeats = draft.extraFeats.flatMap((id) => ix.feats.get(id) ?? []);
  const extraLevels = extraFeatLevels(extraFeats, draft, ix);

  const steps: LevelStep[] = [];
  let before: Snapshot | undefined;
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const now = snapshot(draft, ix, cls, level);
    const { d } = now;
    const gains = cls.progress.find((p) => p.level === level);
    const chosen = chosenOptions(d, cls);
    const earlierFeats = new Set(before ? givenFeats(before.d, ix).map((f) => f.id) : []);
    const givenRanks = Array.from({ length: 11 }, (_, rank) => rank).filter((rank) => rankLevel(rank) === level);
    const earlierSpells = before && cls.casting ? spellsToPick(cls.casting, level - 1) : [];
    const entries = [
      ...(level === 1 ? startEntries(now, ix, cls) : gains ? levelEntries(now, ix, gains) : []),
      share("Compétences", skills, level, before ? skillPlan(before.d, ix).picks : 0, skillPlan(d, ix).picks),
      ...(cls.casting ? spellsToPick(cls.casting, level) : []).map((count, i) =>
        share(
          `Sorts de rang ${i + 1}`,
          spells.filter((s) => s.rank === i + 1).map((s) => s.name),
          level,
          earlierSpells[i] ?? 0,
          count,
        ),
      ),
      ...(before ? archetypeEntries(now, before, ix) : []),
      ...dedications(d).flatMap((ded) => {
        const earlier = before ? archetypeCounts(dedications(before.d).find((o) => o.id === ded.id), before.d) : [];
        const { cantrips = [], spells = [] } = draft.archetypes[ded.id] ?? {};
        return archetypeCounts(ded, d).map((count, rank) => {
          const names = [...cantrips, ...spells].flatMap((id) => ix.spells.get(id) ?? []).filter((s) => (s.cantrip ? 0 : s.rank) === rank).map((s) => s.name);
          return share(`${rank ? `Sorts de rang ${rank}` : "Tours de magie"} (${archetypeName(ded, ix).toLowerCase()})`, names, level, earlier[rank] ?? 0, count);
        });
      }),
      entry("Dons reçus", [level === 1 ? pick(ix.feats, pick(ix.backgrounds, d.background)?.feat ?? null)?.name : null, ...givenFeats(d, ix).map((f) => (earlierFeats.has(f.id) ? null : f.name))], 0),
      {
        ...entry("Dons en plus", extraFeats.filter((_, i) => extraLevels[i] === level).map((f) => f.name), 0),
        missing: level === draft.level ? Math.max(0, extraFeatLimit(draft, ix) - extraFeats.length) : 0,
      },
      entry("Sorts reçus", [...new Set(givenRanks.flatMap((rank) => [...givenSpells(d, chosen, rank), ...extraSpells.filter((s) => (s.cantrip ? 0 : s.rank) === rank).map((s) => s.name)]))], 0),
    ];
    steps.push({ level, gains: gainsAt(now, before, cls), features: level === 1 ? cls.features : (gains?.features ?? []), entries: entries.filter((e) => e.names.length || e.missing) });
    before = now;
  }
  return steps;
}
