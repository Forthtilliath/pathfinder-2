/** The part of the character sheet that comes from archetypes. */
import { archetypeName, archetypeSlots, archetypeTradition, dedicationGroup, dedicationOption, dedications } from "./dedications.ts";
import { proficiency, type Ranks } from "./levels.ts";
import type { RulesIndex } from "./rules.ts";
import type { Attribute, Draft } from "./types.ts";

export interface ArchetypeSpells {
  /** Name of the class. */
  name: string;
  tradition: string;
  mode: string;
  attack: number;
  dc: number;
  cantrips: string[];
  ranks: { rank: number; slots: number; names: string[] }[];
}

/** Some options repeat the title of their group: « Lignage : Impérial ». */
export const withoutTitle = (title: string, name: string): string => name.replace(new RegExp(`^${title}\\s*:\\s*`), "");

/** "Barde (Muse : Virtuose)" for each archetype. */
export const archetypeLines = (d: Draft, ix: RulesIndex): string[] =>
  dedications(d).map((ded) => {
    const title = dedicationGroup(ded, ix)?.title;
    const option = dedicationOption(ded, ix)?.name;
    return title && option ? `${archetypeName(ded, ix)} (${title} : ${withoutTitle(title, option)})` : archetypeName(ded, ix);
  });

export const archetypeLores = (d: Draft): string[] => dedications(d).flatMap((ded) => ded.rule.lore ?? []);

export function archetypeSpells(d: Draft, ix: RulesIndex, mods: Record<Attribute, number>, ranks: Ranks): ArchetypeSpells[] {
  const names = (ids: string[]) => ids.flatMap((id) => ix.spells.get(id)?.name ?? []);
  return dedications(d).flatMap((ded) => {
    const { casting } = ded.rule;
    if (!casting) return [];
    const attack = Math.max(...casting.attributes.map((a) => mods[a])) + proficiency(ranks.spellcasting, d.level);
    return [
      {
        name: archetypeName(ded, ix),
        tradition: archetypeTradition(ded, ix) ?? "",
        mode: casting.mode === "prepared" ? "préparés" : "spontanés",
        attack,
        dc: 10 + attack,
        cantrips: names(ded.choices.cantrips),
        ranks: archetypeSlots(d, casting).map((slots, i) => ({ rank: i + 1, slots, names: names(ded.choices.spells.filter((id) => ix.spells.get(id)?.rank === i + 1)) })),
      },
    ];
  });
}
