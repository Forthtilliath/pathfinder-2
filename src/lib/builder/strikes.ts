/** Attack and damage of the fist and of each weapon owned. */
import { signed } from "./attributes.ts";
import { DEX_DAMAGE_CHOICE, FIST_DICE } from "./class-rules.ts";
import { favoredWeapons, type RulesIndex } from "./rules.ts";
import type { Attribute, ClassChoice, ClassOption, Draft, ItemOption, RankValue } from "./types.ts";

export interface Strike {
  name: string;
  /** Bonus of the first, second and third attack of a turn. */
  attacks: [number, number, number];
  damage: string;
  range?: string;
  traits: string[];
  trained: boolean;
}

type Weapon = NonNullable<ItemOption["weapon"]>;

const FIST: Weapon = {
  category: "unarmed",
  group: "Pugilat",
  damage: "1d4 C",
  ranged: false,
  thrown: false,
  finesse: true,
  agile: true,
  propulsive: false,
  traits: ["Agile", "Finesse", "Non-létal"],
};

/** Best rank among the weapon category, the special group of the class and the deity's favored weapon. */
export function weaponRank(w: Weapon, cls: ClassOption | undefined, favored: boolean): RankValue {
  if (!cls) return 0;
  const special = w.special && w.category !== "advanced" ? cls.special[w.special] : 0;
  return Math.max(cls.attacks[w.category], special, favored ? 1 : 0) as RankValue;
}

function damageBonus(w: Weapon, mods: Record<Attribute, number>, dexDamage: boolean): number {
  if (w.special === "bomb") return 0;
  if (w.propulsive) return mods.str > 0 ? Math.floor(mods.str / 2) : mods.str;
  if (w.ranged && !w.thrown) return 0;
  return dexDamage && w.finesse && !w.ranged ? Math.max(mods.dex, mods.str) : mods.str;
}

export function strikes(d: Draft, ix: RulesIndex, mods: Record<Attribute, number>, cls: ClassOption | undefined, chosen: ClassChoice[]): Strike[] {
  const dexDamage = chosen.some((c) => c.id === DEX_DAMAGE_CHOICE);
  const fistDie = FIST_DICE[cls?.id ?? ""];
  const fist = fistDie ? { ...FIST, damage: `${fistDie} C` } : FIST;
  const favored = new Set(favoredWeapons(d, ix).map((w) => w.id));
  const owned = d.weapons.flatMap((id) => {
    const item = ix.items.get(id);
    return item?.weapon ? [{ name: item.name, weapon: item.weapon, favored: favored.has(id) }] : [];
  });
  return [...owned, { name: "Poing", weapon: fist, favored: false }].map(({ name, weapon: w, favored }) => {
    const rank = weaponRank(w, cls, favored);
    const attribute = w.ranged ? mods.dex : w.finesse ? Math.max(mods.str, mods.dex) : mods.str;
    const first = attribute + (rank ? 1 + rank * 2 : 0);
    const step = w.agile ? 4 : 5;
    const bonus = damageBonus(w, mods, dexDamage);
    return {
      name,
      attacks: [first, first - step, first - 2 * step],
      damage: bonus ? w.damage.replace(/^(\S+)/, `$1${signed(bonus)}`) : w.damage,
      range: w.range,
      traits: w.traits,
      trained: rank > 0,
    };
  });
}
