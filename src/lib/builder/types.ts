/** Types of the character builder: rules data (built at compile time) and the player's choices. */
import type { ActionCost, Rarity } from "../types";

export const ATTRIBUTES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Attribute = (typeof ATTRIBUTES)[number];

/** 0 untrained, 1 trained, 2 expert (nothing higher at level 1). */
export type RankValue = 0 | 1 | 2;

export const TRADITIONS = ["Arcanique", "Divine", "Occulte", "Primordial"] as const;
export type Tradition = (typeof TRADITIONS)[number];

/** One attribute boost: the attributes it may go to (a single one when it is fixed). */
export type Slot = Attribute[];

/** Anything the player can pick from a list. */
export interface Option {
  id: string;
  name: string;
  /** Page path and preview path, e.g. "ascendances/nain". */
  path: string;
  rarity: Rarity;
  excerpt?: string;
  /** Short facts shown under the name. */
  meta?: string;
}

export interface AncestryOption extends Option {
  hp: number;
  size: string;
  /** Metres. */
  speed: number;
  senses?: string;
  slots: Slot[];
  flaw?: Attribute;
  feats: string[];
}

export interface HeritageOption extends Option {
  /** Ancestry id; absent for versatile heritages. */
  ancestry?: string;
  /** Ancestry feats opened by a versatile heritage. */
  feats: string[];
}

export interface BackgroundOption extends Option {
  slots: Slot[];
  skills: string[];
  /** Skills left to the player by the background. */
  skillPicks: number;
  lore?: string;
  feat?: string;
}

/** One choice inside a class (muse, instinct, order…) and what it grants. */
export interface ClassChoice extends Option {
  skills: string[];
  skillPicks: number;
  tradition?: Tradition;
  /** The choice sets the key attribute. */
  keyAttribute?: Attribute;
  /** The choice allows another key attribute. */
  extraKeyAttribute?: Attribute;
}

export interface ChoiceGroup {
  id: string;
  title: string;
  pick: number;
  options: ClassChoice[];
}

export interface Casting {
  /** null: given by a class choice (bloodline, patron, eidolon). */
  tradition: Tradition | null;
  mode: "prepared" | "spontaneous";
  /** Rank 1 spell slots per day. */
  slots: number;
  cantrips: number;
  spells: number;
  note?: string;
}

export type WeaponCategory = "unarmed" | "simple" | "martial" | "advanced";
export type ArmorCategory = "unarmored" | "light" | "medium" | "heavy";
export type Save = "fortitude" | "reflex" | "will";

export interface ClassOption extends Option {
  hp: number;
  keyAttributes: Attribute[];
  perception: RankValue;
  saves: Record<Save, RankValue>;
  skills: string[];
  /** Skills to pick one of (fighter: Acrobatics or Athletics). */
  skillChoice?: string[];
  skillPicks: number;
  attacks: Record<WeaponCategory, RankValue>;
  /** Simple and martial firearms and crossbows (gunslinger), alchemical bombs (alchemist). */
  special: Record<"firearm" | "bomb", RankValue>;
  defenses: Record<ArmorCategory, RankValue>;
  hasClassDc: boolean;
  hasSpellDc: boolean;
  spellAttribute?: Attribute;
  needsDeity: boolean;
  casting?: Casting;
  features: { name: string; path?: string }[];
  groups: ChoiceGroup[];
  hasClassFeat: boolean;
  feats: string[];
}

export interface FeatOption extends Option {
  category: string;
  cost?: ActionCost;
  prerequisites?: string;
}

export interface SpellOption extends Option {
  cantrip: boolean;
  traditions: Tradition[];
  cost?: ActionCost;
}

export interface ItemOption extends Option {
  kind: "weapon" | "armor" | "shield" | "gear";
  /** Copper pieces. */
  price: number;
  /** Tenths of Bulk (light = 1). */
  bulk: number;
  weapon?: {
    category: WeaponCategory;
    group: string;
    special?: "firearm" | "bomb";
    damage: string;
    /** Printed range or range increment, in metres. */
    range?: string;
    /** Ranged weapon (as opposed to a thrown melee weapon). */
    ranged: boolean;
    thrown: boolean;
    finesse: boolean;
    agile: boolean;
    propulsive: boolean;
    traits: string[];
  };
  armor?: { category: ArmorCategory; ac: number; dexCap: number | null; checkPenalty: number; speedPenalty: number; strength: number; flexible: boolean; noisy: boolean };
  shield?: { ac: number; hardness: number; hp: string };
}

export interface DeityOption {
  id: string;
  name: string;
  skill?: string;
  /** Favored weapons, "Arc long" and "Arc court" for a few deities. */
  weapons: { id: string; name: string }[];
}

export interface SkillDef {
  id: string;
  name: string;
  attribute: Attribute;
}

export interface BuilderData {
  ancestries: AncestryOption[];
  heritages: HeritageOption[];
  backgrounds: BackgroundOption[];
  classes: ClassOption[];
  feats: FeatOption[];
  spells: SpellOption[];
  items: ItemOption[];
  deities: DeityOption[];
  skills: SkillDef[];
}

/** The player's choices. Everything else is computed from them. */
export interface Draft {
  version: 1;
  name: string;
  player: string;
  concept: string;
  ancestry: string | null;
  heritage: string | null;
  ancestryFeat: string | null;
  background: string | null;
  classId: string | null;
  /** Class choices by group id. */
  choices: Record<string, string[]>;
  classFeat: string | null;
  classNotes: string;
  deity: string | null;
  /** Two free ancestry boosts instead of the printed ones. */
  freeAncestryBoosts: boolean;
  /** One entry per slot; null while the slot is open. */
  ancestryBoosts: (Attribute | null)[];
  backgroundBoosts: (Attribute | null)[];
  keyAttribute: Attribute | null;
  freeBoosts: Attribute[];
  skillChoice: string | null;
  skills: string[];
  lores: string[];
  tradition: Tradition | null;
  cantrips: string[];
  spells: string[];
  armor: string | null;
  shield: string | null;
  weapons: string[];
  gear: { id: string; quantity: number }[];
  extraFeats: string[];
  languages: string;
  appearance: string;
  notes: string;
}
