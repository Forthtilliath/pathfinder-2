/** What the archetypes of a character still need, and the conditions of their dedications that are not met. */
import { ATTRIBUTE_NAMES } from "./attributes.ts";
import { archetypeName, archetypeSlots, archetypeTradition, asksTradition, type Dedication, dedicationGroup, dedicationOption, dedications, takenAbove } from "./dedications.ts";
import { attributeModifiers, pick, type RulesIndex, skillPlan } from "./rules.ts";
import type { Draft } from "./types.ts";

/** Attribute modifier asked by the dedications of classes. */
const REQUIRED = 2;
/** Feats of an archetype to take before the dedication of another one. */
const FEATS_BEFORE_NEXT = 2;

/** Choices a dedication still needs, spells aside, in a few words. */
export function dedicationMissing(ded: Dedication, d: Draft, ix: RulesIndex): string[] {
  const group = dedicationGroup(ded, ix);
  const missing: [boolean, string][] = [
    [!!group && !dedicationOption(ded, ix), group?.title.toLowerCase() ?? ""],
    [asksTradition(ded, ix) && !ded.choices.tradition, "tradition magique"],
    [!!ded.rule.deity && !d.deity, "divinité"],
    [skillPlan(d, ix).choices.has(ded.id) && !ded.choices.skill, "compétence"],
  ];
  const labels = missing.flatMap(([open, label]) => (open ? [label] : []));
  return labels.length ? [`archétype ${archetypeName(ded, ix).toLowerCase()} (${labels.join(", ")})`] : [];
}

/** Cantrips and spells of the archetypes left to pick or to remove, as sentences. */
export function archetypeSpellIssues(d: Draft, ix: RulesIndex): string[] {
  return dedications(d).flatMap((ded) => {
    const { casting } = ded.rule;
    if (!casting) return [];
    const name = archetypeName(ded, ix).toLowerCase();
    if (!archetypeTradition(ded, ix)) return [`Terminez les choix de l'archétype ${name} : ils disent quels sorts il lance.`];
    const issue = (left: number, one: string, many: string, rank = "") =>
      left ? [`${left > 0 ? "Choisissez encore" : "Retirez"} ${Math.abs(left)} ${Math.abs(left) > 1 ? many : one}${rank} (archétype ${name}).`] : [];
    return [
      ...issue(casting.cantrips - ded.choices.cantrips.length, "tour de magie", "tours de magie"),
      ...archetypeSlots(d, casting).flatMap((slots, i) => issue(slots - ded.choices.spells.filter((id) => ix.spells.get(id)?.rank === i + 1).length, "sort", "sorts", ` de rang ${i + 1}`)),
    ];
  });
}

/** Conditions not met when the dedication was taken. They are said, not enforced: a GM may waive them. */
export function dedicationWarnings(ded: Dedication, d: Draft, ix: RulesIndex): string[] {
  const { requires, either } = ded.rule;
  const mods = attributeModifiers({ ...d, level: ded.level ?? d.level }, ix);
  const low = requires.filter((a) => mods[a] < REQUIRED);
  const names = (either ? requires : low).map((a) => `${ATTRIBUTE_NAMES[a]} +${REQUIRED}`);
  const unmet = either ? low.length === requires.length : low.length > 0;
  return [...(unmet ? [`Ce dévouement demande ${names.join(either ? " ou " : " et ")}, que votre personnage n'a pas encore à ce niveau.`] : []), ...earlierArchetype(ded, d, ix)];
}

/** A second dedication has to wait for two other feats of the first archetype. */
function earlierArchetype({ id, level }: Dedication, d: Draft, ix: RulesIndex): string[] {
  if (level === null) return [];
  const before = takenAbove(d).filter((f) => f.id !== id && f.level !== null && f.level <= level);
  const unfinished = before.find(({ id: first, slot }) => {
    const feat = pick(ix.feats, first);
    if (!feat?.dedication || slot !== "classFeat") return false;
    const others = before.filter((f) => f.id !== first && !ix.feats.get(f.id)?.dedication && ix.feats.get(f.id)?.archetypes?.some((a) => feat.archetypes?.includes(a)));
    return others.length < FEATS_BEFORE_NEXT;
  });
  return unfinished ? [`Avant un deuxième dévouement, il faut deux autres dons de l'archétype ouvert par « ${ix.feats.get(unfinished.id)?.name} ».`] : [];
}
