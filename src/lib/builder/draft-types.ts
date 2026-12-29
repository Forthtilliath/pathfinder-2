/** Types of the player's choices. Everything else is computed from them. */
import type { Attribute, Save, Tradition } from "./types.ts";

/** The choices made when gaining one level. */
export interface LevelChoices {
  classFeat: string | null;
  ancestryFeat: string | null;
  skillFeat: string | null;
  generalFeat: string | null;
  skillIncrease: string | null;
  boosts: Attribute[];
  save: Save | null;
}

/** What the player chose with the dedication feat of another class. */
export interface ArchetypeChoices {
  /** Muse, bloodline… of that class. */
  option: string | null;
  skill: string | null;
  tradition: Tradition | null;
  cantrips: string[];
  spells: string[];
}

export const RUNES = ["attack", "striking", "armor", "resilient"] as const;
export type Rune = (typeof RUNES)[number];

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
  /** Feats granted by the GM on top of those of the choices; null until the player says how many. */
  bonusFeats: number | null;
  /** Spells given by a feat, a heritage…, beyond those of the class. */
  extraSpells: string[];
  level: number;
  /** Experience since the last level, below 1,000. */
  xp: number;
  /** Choices by level, from 2. */
  levels: Record<string, LevelChoices>;
  /** Choices of the archetypes, by dedication feat. */
  archetypes: Record<string, ArchetypeChoices>;
  /** Fighter: the weapon group they master. */
  weaponGroup: string | null;
  /** Fundamental runes, from 0 to 3. */
  runes: Record<Rune, number>;
  /** Money won in play, in gold pieces. */
  earned: number;
  languages: string;
  appearance: string;
  notes: string;
  /** What happened at each level, in the player's words. */
  journal: Record<string, string>;
}
