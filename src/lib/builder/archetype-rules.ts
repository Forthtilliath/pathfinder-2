/**
 * Multiclassing: what the dedication feat of each class gives. The imported
 * data only holds it as prose. Ids are checked against the data by
 * tests/archetypes.test.ts.
 */
import type { Ranks } from "./levels.ts";
import type { Attribute, Tradition } from "./types.ts";

/** Feats giving the slots of ranks 1 to 3, 4 to 6, 7 and 8, then one more slot below the two highest ranks. */
type CastingFeats = Record<"basic" | "expert" | "master" | "breadth", string>;

export interface ArchetypeCastingRule {
  /** null: given by the option (bloodline, patron). */
  tradition: Tradition | null;
  /** Several: the best one, as it is the one that opened the archetype. */
  attributes: Attribute[];
  mode: "prepared" | "spontaneous";
  cantrips: number;
  feats: CastingFeats;
}

export interface DedicationRule {
  classId: string;
  /** Attributes asked at +2: all of them, or one with `either`. */
  requires: Attribute[];
  either?: true;
  skills?: string[];
  /** One of these skills, to pick. */
  choice?: string[];
  /** Skills left to the player, on top of those replacing a skill already trained. */
  picks?: number;
  lore?: string;
  /** Choice group of the class: its option is picked too, without its other benefits. */
  group?: string;
  /** What the option gives here: its skills, or one more skill to pick from. */
  optionSkills?: "all" | "choice";
  /** Trained in the skill of the deity. */
  deity?: true;
  ranks?: Partial<Ranks>;
  /** Light and medium armor; heavy armor when already trained in both. */
  armor?: true;
  /** Firearms and crossbows count as simple weapons. */
  firearms?: true;
  /** Feats given, and skill feats to pick. */
  feats?: string[];
  openFeats?: number;
  casting?: ArchetypeCastingRule;
  /** Feat giving 3 hit points per class feat of the archetype. */
  resilience?: string;
  /** What the sheet does not compute. */
  note?: string;
}

const castingFeats = (basic: string, expert: string, master: string, breadth: string): CastingFeats => ({ basic, expert, master, breadth });
const ATHLETIC = ["acrobaties", "athletisme"];

export const DEDICATIONS: Record<string, DedicationRule> = {
  "devouement-alchimiste": { classId: "alchimiste", requires: ["int"], skills: ["artisanat"], ranks: { bomb: 1 } },
  "devouement-animiste": {
    classId: "animiste",
    requires: ["wis"],
    group: "apparitions",
    casting: { tradition: "Divine", attributes: ["wis"], mode: "prepared", cantrips: 2, feats: castingFeats("incantation-animiste-basique", "incantation-animiste-experte", "incantation-animiste-maitre", "magie-de-l-apparition") },
    note: "Notez les connaissances de votre apparition à l'étape « Détails ».",
  },
  "devouement-barbare": { classId: "barbare", requires: ["str", "con"], skills: ["athletisme"], group: "instinct", resilience: "resilience-du-barbare" },
  "devouement-barde": {
    classId: "barde",
    requires: ["cha"],
    skills: ["occultisme", "representation"],
    group: "muse",
    casting: { tradition: "Occulte", attributes: ["cha"], mode: "spontaneous", cantrips: 2, feats: castingFeats("incantation-basique-du-barde", "incantation-experte-du-barde", "incantation-maitre-du-barde", "amplitude-occulte") },
  },
  "devouement-bretteur": { classId: "bretteur", requires: ["cha", "dex"], choice: ["acrobaties"], group: "style", optionSkills: "choice" },
  "devouement-champion": { classId: "champion", requires: ["str", "cha"], skills: ["religion"], deity: true, group: "cause", armor: true, resilience: "resilence-du-champion" },
  "devouement-commandant": { classId: "commandant", requires: ["int"], lore: "Connaissance de la guerre", note: "Notez vos deux tactiques à l'étape « Détails »." },
  "devouement-conjurateur": {
    classId: "conjurateur",
    requires: ["cha"],
    group: "eidolon",
    picks: 2,
    note: "Prenez les deux compétences de votre eidolon à l'étape « Compétences ». Ses statistiques et ses emplacements de sorts ne sont pas calculés.",
  },
  "devouement-druide": {
    classId: "druide",
    requires: ["wis"],
    skills: ["nature"],
    group: "ordre",
    optionSkills: "all",
    casting: { tradition: "Primordial", attributes: ["wis"], mode: "prepared", cantrips: 2, feats: castingFeats("incantation-basique-du-druide", "incantation-experte-du-druide", "incantation-maitre-du-druide", "amplitude-primordiale") },
    note: "Vous apprenez aussi la langue chant sauvage.",
  },
  "devouement-enqueteur": { classId: "enqueteur", requires: ["int"], skills: ["societe"], picks: 1 },
  "devouement-ensorceleur": {
    classId: "ensorceleur",
    requires: ["cha"],
    group: "lignage",
    optionSkills: "all",
    casting: {
      tradition: null,
      attributes: ["cha"],
      mode: "spontaneous",
      cantrips: 2,
      feats: castingFeats("incantation-basique-de-l-ensorceleur", "incantation-experte-de-l-ensorceleur", "incantation-maitre-de-l-ensorceleur", "amplitude-de-lignage"),
    },
  },
  "devouement-exalte": { classId: "exalte", requires: ["str", "dex"], either: true, ranks: { martial: 1 }, resilience: "resilience-exaltee", note: "Notez votre ikône à l'étape « Détails »." },
  "devouement-forgerune": { classId: "forgerune", requires: ["int"], skills: ["artisanat"], note: "Notez vos deux runes à l'étape « Détails »." },
  "devouement-franc-tireur": { classId: "franc-tireur", requires: ["dex"], firearms: true, group: "voie", picks: 1, note: "Prenez la compétence de votre voie à l'étape « Compétences »." },
  "devouement-gardien": { classId: "gardien", requires: ["str", "con"], skills: ["athletisme"], armor: true, resilience: "resilience-du-gardien" },
  "devouement-guerrier": { classId: "guerrier", requires: ["str", "dex"], choice: ATHLETIC, ranks: { martial: 1 }, resilience: "resilience-du-guerrier" },
  "devouement-inventeur": { classId: "inventeur", requires: ["int"], skills: ["artisanat"], feats: ["inventeur-de-genie"], group: "innovation" },
  "devouement-kinetiste": { classId: "kinetiste-ou-cinetiste", requires: ["con"], skills: ["nature"], note: "Notez votre élément à l'étape « Détails »." },
  "devouement-magicien": {
    classId: "magicien",
    requires: ["int"],
    skills: ["arcanes"],
    group: "ecole",
    casting: { tradition: "Arcanique", attributes: ["int"], mode: "prepared", cantrips: 2, feats: castingFeats("incantation-basique-du-magicien", "incantation-experte-du-magicien", "incantation-maitre-du-magicien", "amplitude-arcanique") },
    note: "Votre grimoire contient quatre tours de magie, dont deux préparés chaque jour : choisissez ces deux-là.",
  },
  "devouement-moine": { classId: "moine", requires: ["str", "dex"], choice: ATHLETIC, ranks: { unarmed: 1 }, resilience: "resilience-du-moine" },
  "devouement-necromancien": {
    classId: "necromancien",
    requires: ["int"],
    skills: ["occultisme"],
    casting: { tradition: "Occulte", attributes: ["int"], mode: "prepared", cantrips: 2, feats: castingFeats("incantation-basique-de-necromancien", "incantation-de-necromancien-experte", "incantation-de-necromancien-maitre", "") },
  },
  "devouement-oracle": {
    classId: "oracle",
    requires: ["cha"],
    skills: ["religion"],
    group: "mystere",
    optionSkills: "all",
    casting: { tradition: "Divine", attributes: ["cha"], mode: "spontaneous", cantrips: 2, feats: castingFeats("incantation-basique-de-l-oracle", "incantation-experte-de-l-oracle", "incantation-maitre-de-l-oracle", "elargissement-mysterieux") },
  },
  "devouement-pretre": {
    classId: "pretre",
    requires: ["wis"],
    skills: ["religion"],
    deity: true,
    casting: { tradition: "Divine", attributes: ["wis"], mode: "prepared", cantrips: 2, feats: castingFeats("incantation-basique-du-pretre", "incantation-experte-du-pretre", "incantation-maitre-du-pretre", "amplitude-divine") },
  },
  "devouement-psychiste": {
    classId: "psychiste",
    requires: ["int", "cha"],
    either: true,
    skills: ["occultisme"],
    group: "conscient",
    casting: { tradition: "Occulte", attributes: ["int", "cha"], mode: "spontaneous", cantrips: 1, feats: castingFeats("incantation-basique-du-psychiste", "incantation-experte-du-psychiste", "incantation-maitre-du-psychiste", "") },
    note: "Votre tour de magie doit être un de ceux de votre esprit conscient.",
  },
  "devouement-rodeur": { classId: "rodeur", requires: ["dex"], skills: ["survie"], resilience: "resilience-du-rodeur" },
  "devouement-roublard": { classId: "roublard", requires: ["dex"], choice: ["discretion", "vol"], picks: 1, openFeats: 1, ranks: { light: 1 }, note: "Le don de compétence offert se prend à l'étape « Dons en plus »." },
  "devouement-sorcier": {
    classId: "sorcier",
    requires: ["int"],
    group: "patron",
    optionSkills: "all",
    casting: { tradition: null, attributes: ["int"], mode: "prepared", cantrips: 1, feats: castingFeats("incantation-basique-du-sorcier", "incantation-experte-du-sorcier", "incantation-maitre-du-sorcier", "amplitude-du-patron") },
    note: "Votre familier connaît deux tours de magie, dont un préparé chaque jour : choisissez celui-là.",
  },
  "devouement-thaumaturge": { classId: "thaumaturge", requires: ["cha"], choice: ["arcanes", "nature", "occultisme", "religion"], group: "implement" },
};

/** Archetype feats that raise a proficiency, from the level given. */
export const FEAT_RANKS: Record<string, { level: number; ranks: Partial<Ranks> }[]> = {
  "vigueur-du-juggernaut": [{ level: 12, ranks: { fortitude: 3 } }],
  "vigueur-blindee": [{ level: 12, ranks: { fortitude: 3 } }],
  derobade: [{ level: 12, ranks: { reflex: 3 } }],
  resolu: [{ level: 12, ranks: { will: 3 } }],
  "denicheur-maitre-enqueteur": [{ level: 12, ranks: { perception: 3 } }],
  "denicheur-maitre-rodeur": [{ level: 12, ranks: { perception: 3 } }],
  "oeil-d-aigle": [{ level: 12, ranks: { perception: 3 } }],
  "expert-en-armes-diverses": [{ level: 12, ranks: { simple: 2, martial: 2, advanced: 1 } }],
  "artisan-brillant": [
    { level: 4, ranks: { crafting: 2 } },
    { level: 7, ranks: { crafting: 3 } },
    { level: 15, ranks: { crafting: 4 } },
  ],
};
