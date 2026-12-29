/** Computes the character sheet from the choices. The page and the PDF both draw this object. */
import { archetypeLines, archetypeLores, type ArchetypeSpells, archetypeSpells, withoutTitle } from "./archetype-sheet.ts";
import { ATTRIBUTE_NAMES, signed } from "./attributes.ts";
import { resilienceHp } from "./dedications.ts";
import { classRanks, gainedLevels, increasedSkills, levelChoices, proficiency, type Ranks, spellSlots } from "./levels.ts";
import { attributeModifiers, chosenOptions, givenFeats, givenSpells, pick, type RulesIndex, trainedSkills } from "./rules.ts";
import { type Strike, strikes } from "./strikes.ts";
import { ATTRIBUTES, type Attribute, type Draft, type ItemOption, type RankValue, type Save } from "./types.ts";

export const STARTING_MONEY = 1500;
export const RANK_NAMES: Record<RankValue, string> = { 0: "Inexpérimenté", 1: "Qualifié", 2: "Expert", 3: "Maître", 4: "Légendaire" };
const SAVE_ATTRIBUTES: Record<Save, Attribute> = { fortitude: "con", reflex: "dex", will: "wis" };
export const SAVE_NAMES: Record<Save, string> = { fortitude: "Vigueur", reflex: "Réflexes", will: "Volonté" };

export interface Rated {
  name: string;
  rank: RankValue;
  total: number;
}

export interface SheetSkill extends Rated {
  id: string;
  attribute: Attribute;
}

export interface Sheet {
  level: number;
  xp: number;
  name: string;
  player: string;
  concept: string;
  ancestry?: string;
  heritage?: string;
  background?: string;
  className?: string;
  /** "Muse : Virtuose". */
  choices: { title: string; value: string }[];
  classNotes: string;
  deity?: string;
  attributes: { id: Attribute; name: string; mod: number; key: boolean }[];
  hp: number | null;
  ac: number;
  acDetail: string;
  shield?: { name: string; ac: number; hardness: number; hp: string };
  speed: number | null;
  size?: string;
  senses?: string;
  perception: Rated | null;
  saves: Rated[];
  classDc: number | null;
  spellAttack: number | null;
  spellDc: number | null;
  skills: SheetSkill[];
  lores: Rated[];
  strikes: Strike[];
  feats: { name: string; source: string }[];
  features: string[];
  /** One line per spell rank with slots or known spells. given: by a class choice, a feat or a heritage. */
  spells?: { tradition: string; mode: string; cantrips: string[]; givenCantrips: string[]; ranks: { rank: number; slots: number; names: string[]; given: string[] }[] };
  archetypeSpells: ArchetypeSpells[];
  equipment: { name: string; quantity: number }[];
  bulk: string;
  overloaded: boolean;
  /** Copper pieces left; negative when the budget is exceeded. */
  money: number;
  languages: string;
  appearance: string;
  notes: string;
}

/** 1230 → "12 po 3 pa". */
export function formatMoney(copper: number): string {
  const n = Math.abs(copper);
  const parts = [
    [Math.floor(n / 100), "po"],
    [Math.floor(n / 10) % 10, "pa"],
    [n % 10, "pc"],
  ].filter(([v]) => v);
  return (copper < 0 ? "-" : "") + (parts.map(([v, unit]) => `${v} ${unit}`).join(" ") || "0 po");
}

export const formatMetres = (m: number): string => `${String(m).replace(".", ",")} m`;

/** Every bought item with its quantity. */
export function ownedItems(d: Draft, ix: RulesIndex): { item: ItemOption; quantity: number }[] {
  const single = [d.armor, d.shield, ...d.weapons].map((id) => ({ id, quantity: 1 }));
  return [...single, ...d.gear].flatMap(({ id, quantity }) => {
    const item = pick(ix.items, id);
    return item ? [{ item, quantity }] : [];
  });
}

const spent = (owned: { item: ItemOption; quantity: number }[]) => owned.reduce((n, o) => n + o.item.price * o.quantity, 0);

function armorClass(armor: ItemOption["armor"], d: Draft, ranks: Ranks, dex: number) {
  const category = armor?.category ?? "unarmored";
  const bonus = proficiency(ranks[category], d.level);
  const dexBonus = armor && armor.dexCap !== null ? Math.min(dex, armor.dexCap) : dex;
  const item = (armor?.ac ?? 0) + d.runes.armor;
  const detail = `10 ${signed(dexBonus)} Dex ${signed(bonus)} maîtrise${item ? ` ${signed(item)} armure` : ""}`;
  return { ac: 10 + dexBonus + bonus + item, detail };
}

function feats(d: Draft, ix: RulesIndex): Sheet["feats"] {
  const list: [string | null | undefined, string][] = [
    [d.ancestryFeat, "ascendance"],
    [pick(ix.backgrounds, d.background)?.feat, "historique"],
    [d.classFeat, "classe"],
    ...Array.from({ length: d.level - 1 }, (_, i) => i + 2).flatMap((level): [string | null, string][] => {
      const c = levelChoices(d, level);
      return [c.ancestryFeat, c.classFeat, c.generalFeat, c.skillFeat].map((id) => [id, `niveau ${level}`]);
    }),
    ...d.extraFeats.map((id): [string, string] => [id, "en plus"]),
  ];
  const picked = list.flatMap(([id, source]) => {
    const feat = pick(ix.feats, id ?? null);
    return feat ? [{ id: feat.id, name: feat.name, source }] : [];
  });
  const known = new Set(picked.map((f) => f.id));
  return [...givenFeats(d, ix).filter((f) => !known.has(f.id)), ...picked].map(({ name, source }) => ({ name, source }));
}

export function buildSheet(d: Draft, ix: RulesIndex): Sheet {
  const ancestry = pick(ix.ancestries, d.ancestry);
  const background = pick(ix.backgrounds, d.background);
  const cls = pick(ix.classes, d.classId);
  const chosen = chosenOptions(d, cls);
  const mods = attributeModifiers(d, ix);
  const ranks = classRanks(d, cls, chosen);
  const rate = (name: string, rank: RankValue, attribute: Attribute, penalty = 0): Rated => ({
    name,
    rank,
    total: mods[attribute] + proficiency(rank, d.level) + penalty,
  });

  const armor = pick(ix.items, d.armor)?.armor;
  const strongEnough = !armor || mods.str >= armor.strength;
  const defense = armorClass(armor, d, ranks, mods.dex);
  const checkPenalty = (skill: string): number => {
    if (!armor || (armor.flexible && ["acrobaties", "athletisme"].includes(skill))) return 0;
    if (strongEnough && !(armor.noisy && skill === "discretion")) return 0;
    return armor.checkPenalty;
  };
  // Enough Strength takes 1.5 m off the speed penalty.
  const speedPenalty = armor ? Math.min(0, armor.speedPenalty + (strongEnough ? 1.5 : 0)) : 0;

  const save = (s: Save): Rated => {
    const rated = rate(SAVE_NAMES[s], ranks[s] as RankValue, SAVE_ATTRIBUTES[s]);
    return { ...rated, total: rated.total + d.runes.resilient };
  };
  const skillRanks = increasedSkills(d, trainedSkills(d, ix));
  if (ranks.crafting) skillRanks.set("artisanat", Math.max(ranks.crafting, skillRanks.get("artisanat") ?? 0) as RankValue);
  const shieldItem = pick(ix.items, d.shield);
  const owned = ownedItems(d, ix);
  const bulk = owned.reduce((n, o) => n + o.item.bulk * o.quantity, 0);
  const key = d.keyAttribute ? mods[d.keyAttribute] : null;
  const spellAttribute = cls?.spellAttribute ?? d.keyAttribute;
  const spellMod = cls?.hasSpellDc && spellAttribute ? mods[spellAttribute] + proficiency(ranks.spellcasting, d.level) : null;
  const names = (ids: string[]) => ids.flatMap((id) => ix.spells.get(id)?.name ?? []);
  const ofRank = (ids: string[], rank: number) => names(ids.filter((id) => (ix.spells.get(id)?.cantrip ? 0 : ix.spells.get(id)?.rank) === rank));
  const given = (rank: number) => [...new Set([...givenSpells(d, chosen, rank), ...ofRank(d.extraSpells, rank)])];
  const archetypes = archetypeLines(d, ix);

  return {
    level: d.level,
    xp: d.xp,
    name: d.name.trim(),
    player: d.player.trim(),
    concept: d.concept.trim(),
    ancestry: ancestry?.name,
    heritage: pick(ix.heritages, d.heritage)?.name,
    background: background?.name,
    className: cls?.name,
    choices: [
      ...(cls?.groups ?? []).flatMap((g) => {
        const list = g.options.filter((o) => d.choices[g.id]?.includes(o.id)).map((o) => o.name).join(", ");
        return list ? [{ title: g.title, value: withoutTitle(g.title, list) }] : [];
      }),
      ...(archetypes.length ? [{ title: archetypes.length > 1 ? "Archétypes" : "Archétype", value: archetypes.join(", ") }] : []),
    ],
    classNotes: d.classNotes.trim(),
    deity: pick(ix.deities, d.deity)?.name,
    attributes: ATTRIBUTES.map((id) => ({ id, name: ATTRIBUTE_NAMES[id], mod: mods[id], key: d.keyAttribute === id })),
    hp: ancestry && cls ? ancestry.hp + (cls.hp + mods.con) * d.level + resilienceHp(d, ix) : null,
    ac: defense.ac,
    acDetail: defense.detail,
    shield: shieldItem?.shield && { name: shieldItem.name, ...shieldItem.shield },
    speed: ancestry ? Math.max(1.5, ancestry.speed + speedPenalty) : null,
    size: ancestry?.size,
    senses: ancestry?.senses,
    perception: cls ? rate("Perception", ranks.perception as RankValue, "wis") : null,
    saves: (Object.keys(SAVE_NAMES) as Save[]).map(save),
    classDc: cls?.hasClassDc && key !== null ? 10 + key + proficiency(ranks.classDc, d.level) : null,
    spellAttack: spellMod,
    spellDc: spellMod === null ? null : 10 + spellMod,
    skills: [...ix.skills.values()].map((s) => {
      const rank = skillRanks.get(s.id) ?? 0;
      const physical = s.attribute === "str" || s.attribute === "dex";
      return { id: s.id, attribute: s.attribute, ...rate(s.name, rank, s.attribute, physical ? checkPenalty(s.id) : 0) };
    }),
    lores: [...new Set([...(background?.lore ? [background.lore] : []), ...archetypeLores(d), ...d.lores.map((l) => l.trim()).filter(Boolean)])].map((l) => rate(l, 1, "int")),
    strikes: strikes(d, ix, mods, cls, chosen, ranks),
    feats: feats(d, ix),
    features: [...(cls?.features ?? []), ...gainedLevels(cls, d).flatMap((l) => l.features)].map((f) => f.name),
    spells: cls?.casting && {
      tradition: d.tradition ?? "",
      mode: cls.casting.mode === "prepared" ? "préparés" : "spontanés",
      cantrips: names(d.cantrips),
      givenCantrips: given(0),
      ranks: spellSlots(cls.casting, d.level)
        .map((slots, i) => ({ rank: i + 1, slots, names: ofRank(d.spells, i + 1), given: given(i + 1) }))
        .filter((r) => r.slots || r.names.length || r.given.length),
    },
    archetypeSpells: archetypeSpells(d, ix, mods, ranks),
    equipment: owned.map((o) => ({ name: o.item.name, quantity: o.quantity })),
    bulk: `${Math.floor(bulk / 10)}${bulk % 10 ? ` + ${bulk % 10} L` : ""} / ${5 + mods.str}`,
    overloaded: Math.floor(bulk / 10) > 5 + mods.str,
    money: STARTING_MONEY + d.earned * 100 - spent(owned),
    languages: d.languages.trim(),
    appearance: d.appearance.trim(),
    notes: d.notes.trim(),
  };
}
