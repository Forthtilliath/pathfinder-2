/** The steps of the builder and what is still missing in each. */
import { FREE_BOOSTS, chosenOptions, givenTradition, pick, type RulesIndex, skillPlan } from "./rules.ts";
import { gainedLevels, groupRank, LEVEL_BOOSTS, levelChoices, spellsToPick } from "./levels.ts";
import { formatMoney, ownedItems, STARTING_MONEY } from "./sheet.ts";
import type { Draft } from "./types.ts";

export type StepId = "concept" | "ancestry" | "background" | "class" | "attributes" | "skills" | "levels" | "spells" | "equipment" | "finish";

export interface StepDef {
  id: StepId;
  label: string;
  title: string;
  intro: string;
}

const STEPS: StepDef[] = [
  { id: "concept", label: "Idée", title: "Qui voulez-vous jouer ?", intro: "Un nom et une idée en quelques mots suffisent. Tout reste modifiable jusqu'à la fin." },
  { id: "ancestry", label: "Ascendance", title: "Choisissez une ascendance", intro: "Le peuple de votre personnage : il fixe sa taille, sa vitesse et une partie de ses points de vie." },
  { id: "background", label: "Historique", title: "Choisissez un historique", intro: "Sa vie avant l'aventure. Elle donne deux primes d'attributs, une compétence et souvent un don." },
  { id: "class", label: "Classe", title: "Choisissez une classe", intro: "Ce que votre personnage fait en combat et ailleurs. C'est le choix qui compte le plus." },
  { id: "attributes", label: "Attributs", title: "Répartissez les primes d'attributs", intro: "Chaque prime vaut +1. Pour commencer simplement : montez d'abord l'attribut essentiel de la classe." },
  { id: "skills", label: "Compétences", title: "Choisissez les compétences", intro: "Vous êtes qualifié dans chacune : elle gagne +3. Celles déjà cochées viennent de vos choix précédents." },
  { id: "levels", label: "Niveaux", title: "Choisissez les améliorations", intro: "Chaque niveau gagné ouvre de nouveaux choix. Le reste (points de vie, maîtrises, aptitudes) se met à jour tout seul." },
  { id: "spells", label: "Sorts", title: "Choisissez les sorts", intro: "Les tours de magie se lancent à volonté, les sorts de rang 1 un nombre limité de fois par jour." },
  { id: "equipment", label: "Équipement", title: "Achetez l'équipement", intro: "Vous commencez avec 15 pièces d'or. Prenez une arme, une armure si votre classe s'en sert, puis le reste." },
  { id: "finish", label: "Finitions", title: "Dernières touches", intro: "Complétez ce que vous voulez, vérifiez la feuille, puis téléchargez-la." },
];

/** The spells step only exists for spellcasting classes, the levels one from level 2. */
export const visibleSteps = (d: Draft, ix: RulesIndex): StepDef[] =>
  STEPS.filter((s) => (s.id === "spells" ? !!pick(ix.classes, d.classId)?.casting : s.id !== "levels" || d.level > 1));

const count = (n: number, singular: string, plural = `${singular}s`) => `${n} ${n > 1 ? plural : singular}`;

function classIssues(d: Draft, ix: RulesIndex): string[] {
  const cls = pick(ix.classes, d.classId);
  if (!cls) return ["Choisissez une classe."];
  const groups = cls.groups.filter((g) => (d.choices[g.id]?.length ?? 0) < g.pick).map((g) => `Choisissez : ${g.title.toLowerCase()}.`);
  return [
    ...groups,
    ...(cls.needsDeity && !d.deity ? ["Choisissez une divinité."] : []),
    ...(cls.hasClassFeat && !d.classFeat ? ["Choisissez un don de classe."] : []),
  ];
}

function attributeIssues(d: Draft, ix: RulesIndex): string[] {
  const missing: string[] = [];
  if (!d.ancestry || !d.background || !d.classId) missing.push("Choisissez d'abord l'ascendance, l'historique et la classe.");
  const open = [...d.ancestryBoosts, ...d.backgroundBoosts].filter((b) => b === null).length;
  if (open) missing.push(`Placez encore ${count(open, "prime")} d'ascendance ou d'historique.`);
  if (pick(ix.classes, d.classId) && !d.keyAttribute) missing.push("Choisissez l'attribut essentiel de la classe.");
  const free = FREE_BOOSTS - d.freeBoosts.length;
  if (free > 0) missing.push(`Placez encore ${count(free, "prime libre", "primes libres")}.`);
  return missing;
}

function skillIssues(d: Draft, ix: RulesIndex): string[] {
  const cls = pick(ix.classes, d.classId);
  const left = skillPlan(d, ix).picks - d.skills.length - d.lores.filter((l) => l.trim()).length;
  return [
    ...(cls?.skillChoice && !d.skillChoice ? ["Choisissez la compétence de classe."] : []),
    ...(left > 0 ? [`Choisissez encore ${count(left, "compétence")}.`] : []),
    ...(left < 0 ? [`Retirez ${count(-left, "compétence")}.`] : []),
  ];
}

/** What a level still offers, in a few words. */
export function levelMissing(d: Draft, ix: RulesIndex, level: number): string[] {
  const gains = gainedLevels(pick(ix.classes, d.classId), d).find((l) => l.level === level);
  if (!gains) return [];
  const c = levelChoices(d, level);
  const missing: [boolean, string][] = [
    [gains.boosts && c.boosts.length < LEVEL_BOOSTS, "primes d'attributs"],
    [gains.classFeat && !c.classFeat, "don de classe"],
    [gains.ancestryFeat && !c.ancestryFeat, "don ancestral"],
    [gains.generalFeat && !c.generalFeat, "don général"],
    [gains.skillFeat && !c.skillFeat, "don de compétence"],
    [gains.skillIncrease && !c.skillIncrease, "amélioration de compétence"],
    [!!gains.saveRank && !c.save, "jet de sauvegarde"],
    [level === 5 && !!groupRank(d, "simple") && !d.weaponGroup, "groupe d'armes"],
  ];
  return missing.flatMap(([open, label]) => (open ? [label] : []));
}

function levelIssues(d: Draft, ix: RulesIndex): string[] {
  if (!d.classId) return ["Choisissez d'abord une classe."];
  return gainedLevels(pick(ix.classes, d.classId), d).flatMap(({ level }) => {
    const missing = levelMissing(d, ix, level);
    return missing.length ? [`Niveau ${level} : ${missing.join(", ")}.`] : [];
  });
}

function spellIssues(d: Draft, ix: RulesIndex): string[] {
  const cls = pick(ix.classes, d.classId);
  if (!cls?.casting) return [];
  if (!d.tradition) return [givenTradition(cls, chosenOptions(d, cls)) ? "" : "Indiquez votre tradition magique."].filter(Boolean);
  const cantrips = cls.casting.cantrips - d.cantrips.length;
  const spells = spellsToPick(cls.casting, d.level).reduce((a, b) => a + b, 0) - d.spells.length;
  return [
    ...(cantrips > 0 ? [`Choisissez encore ${count(cantrips, "tour de magie", "tours de magie")}.`] : []),
    ...(spells > 0 ? [`Choisissez encore ${count(spells, "sort")}${d.level < 3 ? " de rang 1" : ""}.`] : []),
  ];
}

function equipmentIssues(d: Draft, ix: RulesIndex): string[] {
  const owned = ownedItems(d, ix);
  if (!owned.length) return ["Achetez au moins un objet."];
  const over = owned.reduce((n, o) => n + o.item.price * o.quantity, 0) - STARTING_MONEY - d.earned * 100;
  return over > 0 ? [`Vous dépassez votre budget de ${formatMoney(over)}.`] : [];
}

/** Missing choices of a step, as sentences; empty when it is done. */
export function stepIssues(step: StepId, d: Draft, ix: RulesIndex): string[] {
  switch (step) {
    case "concept":
      return d.name.trim() ? [] : ["Donnez un nom à votre personnage."];
    case "ancestry":
      return [
        ...(d.ancestry ? [] : ["Choisissez une ascendance."]),
        ...(d.ancestry && !d.heritage ? ["Choisissez un héritage."] : []),
        ...(d.ancestry && !d.ancestryFeat ? ["Choisissez un don ancestral."] : []),
      ];
    case "background":
      return d.background ? [] : ["Choisissez un historique."];
    case "class":
      return classIssues(d, ix);
    case "attributes":
      return attributeIssues(d, ix);
    case "skills":
      return d.classId ? skillIssues(d, ix) : ["Choisissez d'abord une classe."];
    case "levels":
      return levelIssues(d, ix);
    case "spells":
      return spellIssues(d, ix);
    case "equipment":
      return equipmentIssues(d, ix);
    case "finish":
      return [];
  }
}
