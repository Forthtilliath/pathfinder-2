/** Attack and damage of the fist and of each weapon owned. */
import { signed } from "./attributes.ts";
import { DEX_DAMAGE_CHOICE, FIST_DICE } from "./class-rules.ts";
import { dedications } from "./dedications.ts";
import { groupRank, proficiency, type Ranks } from "./levels.ts";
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

/** Best rank among the weapon category, the special group of the class, the deity's favored weapon and the fighter's group. */
export function weaponRank(w: Weapon, d: Draft, ranks: Ranks, favored: boolean): RankValue {
  const special = !w.special ? 0 : w.category === "advanced" ? (w.special === "firearm" ? ranks.advancedFirearm : 0) : ranks[w.special];
  const group = d.weaponGroup === w.group ? groupRank(d, w.category) : 0;
  return Math.max(ranks[w.category], special, favored ? ranks.favored : 0, group) as RankValue;
}

/** Weapon specialization: +2 expert, +3 master, +4 legendary, doubled when greater. */
const specializationDamage = (rank: number, specialization: number) => (rank >= 2 ? rank * specialization : 0);

function damageBonus(w: Weapon, mods: Record<Attribute, number>, dexDamage: boolean): number {
  if (w.special === "bomb") return 0;
  if (w.propulsive) return mods.str > 0 ? Math.floor(mods.str / 2) : mods.str;
  if (w.ranged && !w.thrown) return 0;
  return dexDamage && w.finesse && !w.ranged ? Math.max(mods.dex, mods.str) : mods.str;
}

export function strikes(d: Draft, ix: RulesIndex, mods: Record<Attribute, number>, cls: ClassOption | undefined, chosen: ClassChoice[], ranks: Ranks): Strike[] {
  const dexDamage = chosen.some((c) => c.id === DEX_DAMAGE_CHOICE);
  const fistDie = [cls?.id ?? "", ...dedications(d).map((ded) => ded.rule.classId)].map((id) => FIST_DICE[id]).find((die) => !!die);
  const fist = fistDie ? { ...FIST, damage: `${fistDie} C` } : FIST;
  const favored = new Set(favoredWeapons(d, ix).map((w) => w.id));
  const owned = d.weapons.flatMap((id) => {
    const item = ix.items.get(id);
    return item?.weapon ? [{ name: item.name, weapon: item.weapon, favored: favored.has(id) }] : [];
  });
  return [...owned, { name: "Poing", weapon: fist, favored: false }].map(({ name, weapon: w, favored }) => {
    const rank = weaponRank(w, d, ranks, favored);
    const bomb = w.special === "bomb";
    const attribute = w.ranged ? mods.dex : w.finesse ? Math.max(mods.str, mods.dex) : mods.str;
    const first = attribute + proficiency(rank, d.level) + (bomb ? 0 : d.runes.attack);
    const step = w.agile ? 4 : 5;
    const bonus = damageBonus(w, mods, dexDamage) + specializationDamage(rank, ranks.specialization);
    const dice = bomb ? w.damage : w.damage.replace(/^1d/, `${1 + d.runes.striking}d`);
    return {
      name,
      attacks: [first, first - step, first - 2 * step],
      damage: bonus ? dice.replace(/^(\S+)/, `$1${signed(bonus)}`) : dice,
      range: w.range,
      traits: w.traits,
      trained: rank > 0,
    };
  });
}
