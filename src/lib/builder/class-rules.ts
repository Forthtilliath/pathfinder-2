/**
 * Class rules that the imported data only holds as prose: the choices
 * inside each class, spells known, and a few proficiencies. Ids are checked
 * against the data by tests/builder-data.test.ts.
 */
import type { RankKey } from "../types.ts";
import type { Attribute, Casting, RankValue } from "./types.ts";

export interface GroupRule {
  id: string;
  title: string;
  pick?: number;
  /** Class feature ids; a trailing "*" matches a prefix. */
  options: string[];
}

/** Class archetypes (avenger, vindicator, runelord…) are left out: they rewrite the class. */
export const CLASS_GROUPS: Record<string, GroupRule[]> = {
  alchimiste: [{ id: "champ", title: "Champ de recherche", options: ["artificier", "chirurgien", "mutageniste", "toxicologiste"] }],
  animiste: [
    { id: "pratique", title: "Pratique animiste", options: ["chaman", "liturgiste", "medium"] },
    {
      id: "apparitions",
      title: "Apparitions",
      pick: 2,
      options: [
        "avant-garde-des-eaux-rugissantes",
        "berger-des-vents-erratiques",
        "conservateur-des-bosquets-et-jardins",
        "echo-des-moments-perdus",
        "fabricant-de-chambre-forte",
        "imposteur-des-lieux-caches",
        "lamentation-des-marchandages-sinistres",
        "monarque-des-cours-feeriques",
        "orateur-sifflant",
        "regisseur-de-la-pierre-et-du-feu",
        "revelateur-de-la-joie-perdue",
        "rodeur-dans-l-obscurite-devorante",
        "temoin-d-anciennes-batailles",
        "traqueur-des-sombres-bosquets",
      ],
    },
  ],
  barbare: [{ id: "instinct", title: "Instinct", options: ["instinct-*"] }],
  barde: [{ id: "muse", title: "Muse", options: ["combattant", "enigmatique", "touche-a-tout", "virtuose", "zoophonie"] }],
  bretteur: [{ id: "style", title: "Style", options: ["danseur-de-combat", "escrimeur", "esprit", "fanfaron", "fripouille", "gymnaste"] }],
  champion: [
    { id: "cause", title: "Cause", options: ["grandeur", "iniquite", "justice", "liberation", "obeissance", "profanation", "redemption"] },
  ],
  conjurateur: [{ id: "eidolon", title: "Eidolon", options: ["eidolon-*", "ectoplasme-devoue"] }],
  druide: [{ id: "ordre", title: "Ordre druidique", options: ["ordre-*"] }],
  enqueteur: [{ id: "methodologie", title: "Méthodologie", options: ["methodologie-*"] }],
  ensorceleur: [{ id: "lignage", title: "Lignage", options: ["lignage-*"] }],
  "franc-tireur": [
    {
      id: "voie",
      title: "Voie",
      options: ["voie-de-l-avant-garde", "voie-du-pistolero", "voie-du-sortilero", "voie-du-tireur-d-elite", "voie-du-vagabond"],
    },
  ],
  inventeur: [{ id: "innovation", title: "Innovation", options: ["innovation-d-arme", "innovation-d-armure", "innovation-mortier-leger"] }],
  magicien: [
    {
      id: "ecole",
      title: "École arcanique",
      options: ["ecole-d*", "ecole-elementaire", "branches-d-emeraude", "mages-de-la-tempete-solaire", "scribes-de-la-pluie", "tisseur-des-flots", "uzunjati"],
    },
    {
      id: "these",
      title: "Thèse arcanique",
      options: [
        "baton-nexus",
        "experimentation-mutamagique",
        "harmonisation-avec-le-familier-amelioree",
        "melange-de-sorts",
        "substitution-de-sort",
      ],
    },
  ],
  magus: [
    {
      id: "etude",
      title: "Étude hybride",
      options: [
        "acier-inexorable",
        "arbre-tortueux",
        "dimachere",
        "etincelle-volatile",
        "firmament-distant",
        "foulard-deroulant",
        "maelstrom-resurgent",
        "ombre-ricanante",
        "portee-des-etoiles",
        "targe-etincelante",
      ],
    },
  ],
  necromancien: [
    { id: "art", title: "Art funeste", options: ["faucheur", "marionnettiste"] },
    { id: "fascination", title: "Fascination macabre", options: ["fascination-macabre-*"] },
  ],
  oracle: [
    {
      id: "mystere",
      title: "Mystère",
      options: ["ancetres", "cendres", "combat", "cosmos", "decrepitude", "flammes", "ossements", "savoir", "tempete", "temps", "vie"],
    },
  ],
  pretre: [{ id: "doctrine", title: "Doctrine", options: ["pretre-cloitre", "pretre-combattant"] }],
  psychiste: [
    {
      id: "conscient",
      title: "Esprit conscient",
      options: [
        "l-etreinte-distante",
        "l-oeil-absolu",
        "la-vague-oscillante",
        "le-deplacement-instantane",
        "le-murmure-silencieux",
        "le-reve-materialise",
      ],
    },
    {
      id: "subconscient",
      title: "Esprit subconscient",
      options: ["acceptation-emotionnelle", "connaissances-rassemblees", "discipline-precise", "reverie-vagabonde"],
    },
  ],
  rodeur: [{ id: "specialite", title: "Spécialité du chasseur", options: ["deluge", "precision", "ruse"] }],
  roublard: [{ id: "trafic", title: "Trafic de roublard", options: ["scelerat", "stratege", "voleur", "voyou"] }],
  sorcier: [
    {
      id: "patron",
      title: "Patron",
      options: [
        "baba-yaga",
        "choeur-politique",
        "cobyslarni",
        "devoreur-de-pourriture",
        "gardien-de-la-flamme-de-la-foi",
        "intendant-de-la-nature",
        "l-inscrit",
        "le-courtier-invisible",
        "le-ressentiment",
        "mumures-des-ailes",
        "ombre-sans-etoile",
        "ondulation-dans-les-profondeurs",
        "paradoxe-des-opposes",
        "silence-dans-la-neige",
        "sorcier-moustique",
        "tisseur-de-fils",
      ],
    },
  ],
  thaumaturge: [
    {
      id: "implement",
      title: "Premier implément",
      options: ["amulette", "arme", "baguette", "bouclier", "calice", "cloche", "lanterne", "miroir", "regalia", "tome"],
    },
  ],
};

/** Classes whose other level 1 choices have no page of their own: the player writes them down. */
export const CLASS_NOTES: Record<string, string> = {
  commandant: "Vos tactiques",
  exalte: "Vos trois ikônes",
  forgerune: "Vos quatre runes",
  inventeur: "La modification initiale de votre innovation",
  "kinetiste-ou-cinetiste": "Votre ou vos éléments et vos impulsions",
};

const BOOK_NOTE = "Votre réserve de sorts en contient davantage : choisissez ici ceux que vous préparez le premier jour.";

/** Daily slots: class feature pages. Repertoires: class texts of the Foundry VTT system. */
export const CLASS_CASTING: Record<string, Casting> = {
  animiste: {
    tradition: "Divine",
    mode: "prepared",
    slots: 1,
    cantrips: 2,
    spells: 1,
    note: "Les sorts de vos apparitions s'ajoutent tout seuls à la feuille, en plus de ceux que vous choisissez ici.",
  },
  barde: { tradition: "Occulte", mode: "spontaneous", slots: 2, cantrips: 5, spells: 2 },
  conjurateur: { tradition: null, mode: "spontaneous", slots: 1, cantrips: 5, spells: 1, bounded: true },
  druide: { tradition: "Primordial", mode: "prepared", slots: 2, cantrips: 5, spells: 2 },
  ensorceleur: {
    tradition: null,
    mode: "spontaneous",
    slots: 3,
    cantrips: 4,
    spells: 2,
    note: "Les sorts de votre lignage s'ajoutent tout seuls à la feuille. S'il vous laisse un choix, prenez-les dans « Sorts en plus ».",
  },
  magicien: {
    tradition: "Arcanique",
    mode: "prepared",
    slots: 2,
    cantrips: 5,
    spells: 2,
    note: `${BOOK_NOTE} Votre école ajoute un tour de magie et un sort de son cursus : prenez-les dans « Sorts en plus ».`,
  },
  magus: { tradition: "Arcanique", mode: "prepared", slots: 1, cantrips: 5, spells: 1, bounded: true, note: BOOK_NOTE },
  necromancien: { tradition: "Occulte", mode: "prepared", slots: 1, cantrips: 5, spells: 1, note: BOOK_NOTE },
  oracle: { tradition: "Divine", mode: "spontaneous", slots: 3, cantrips: 5, spells: 3, note: "Les sorts de votre mystère s'ajoutent tout seuls à la feuille, en plus de ceux que vous choisissez ici." },
  pretre: {
    tradition: "Divine",
    mode: "prepared",
    slots: 2,
    cantrips: 5,
    spells: 2,
    note: "Votre source divine ajoute des emplacements réservés au sort Soin ou Mise à mal.",
  },
  psychiste: {
    tradition: "Occulte",
    mode: "spontaneous",
    slots: 1,
    cantrips: 3,
    spells: 1,
    note: "Les sorts de votre esprit conscient s'ajoutent tout seuls à la feuille. Prenez ses tours de magie psy dans « Sorts en plus ».",
  },
  sorcier: { tradition: null, mode: "prepared", slots: 2, cantrips: 5, spells: 2, note: BOOK_NOTE },
};

/** Class skills missing from the imported facts. */
export const SKILL_FIXES: Record<string, { fixed?: string[]; choice?: string[] }> = {
  guerrier: { choice: ["acrobaties", "athletisme"] },
  rodeur: { fixed: ["nature"] },
};

/** The deity's skill is a class skill. */
export const DEITY_CLASSES = new Set(["pretre", "champion"]);

/** The key attribute drives spells, except for these classes. */
export const SPELL_ATTRIBUTES: Record<string, Attribute> = { magus: "int", champion: "cha" };

/** Key attribute left to a class choice (no fact in the data). */
export const KEY_ATTRIBUTE_FIXES: Record<string, Attribute[]> = { psychiste: ["int", "cha"] };

/** Proficiencies granted by a class choice, on top of the class, by level. From the text of each choice. */
export const CHOICE_RANKS: Record<string, { level: number; ranks: Partial<Record<RankKey | "favored", number>> }[]> = {
  "pretre-cloitre": [
    { level: 3, ranks: { fortitude: 2 } },
    { level: 7, ranks: { spellcasting: 2 } },
    { level: 11, ranks: { simple: 2, unarmed: 2, favored: 2 } },
    { level: 15, ranks: { spellcasting: 3 } },
    { level: 19, ranks: { spellcasting: 4 } },
  ],
  "pretre-combattant": [
    { level: 1, ranks: { light: 1, medium: 1, fortitude: 2 } },
    { level: 3, ranks: { martial: 1 } },
    { level: 7, ranks: { simple: 2, unarmed: 2, favored: 2 } },
    { level: 11, ranks: { spellcasting: 2 } },
    { level: 13, ranks: { light: 2, medium: 2 } },
    { level: 15, ranks: { fortitude: 3 } },
    { level: 19, ranks: { spellcasting: 3, favored: 3 } },
  ],
  voyou: [
    { level: 1, ranks: { medium: 1 } },
    { level: 13, ranks: { medium: 2 } },
    { level: 19, ranks: { medium: 3 } },
  ],
};

/** Monk paths to perfection: a save of the player's choice becomes master, another one too, then one legendary. */
export const SAVE_PATHS: Record<string, Record<number, RankValue>> = { moine: { 7: 3, 11: 3, 15: 4 } };

/** Masters one weapon group from level 5. */
export const WEAPON_GROUP_CLASS = "guerrier";

/** Thief racket: Dexterity instead of Strength on the damage of finesse melee attacks. */
export const DEX_DAMAGE_CHOICE = "voleur";
/** Monk fists deal 1d6 (Powerful Fist). */
export const FIST_DICE: Record<string, string> = { moine: "1d6" };
