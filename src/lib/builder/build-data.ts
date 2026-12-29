/**
 * Build-time only: turns the imported entries into the compact data file of the
 * character builder (level 1 options and the numbers they carry).
 */
import { gifts } from "./gifts.ts";
import { entries, plainText, traitName } from "../data.ts";
import { normalize } from "../normalize.ts";
import type { Entry } from "../types.ts";
import { attributeByName, parseAttributes, parseSlots } from "./attributes.ts";
import { archetypeFacts } from "./build-archetypes.ts";
import { buildClasses } from "./build-classes.ts";
import { fact, factHtml, option, relatedFeats } from "./entry-options.ts";
import { ARMOR_CATEGORIES, linkedItems, linkedSkills, parseBulk, parseMetres, parsePrice, stripTags, WEAPON_CATEGORIES } from "./parse.ts";
import type {
  AncestryOption,
  BackgroundOption,
  BuilderData,
  DeityOption,
  FeatOption,
  HeritageOption,
  ItemOption,
  SkillDef,
  SpellOption,
  Tradition,
} from "./types.ts";

/** Starting money: 15 gp. */
export const MAX_PRICE = 1500;

function ancestries(): AncestryOption[] {
  return entries("ancestries").map((e) => ({
    ...option(e),
    hp: Number(fact(e, "Points de vie")),
    size: fact(e, "Taille") ?? "Moyenne",
    speed: parseMetres(fact(e, "Vitesse")),
    senses: fact(e, "Sens"),
    slots: parseSlots(fact(e, "Primes de caractéristique") ?? ""),
    flaw: attributeByName(fact(e, "Défaut de caractéristique") ?? ""),
    feats: relatedFeats(e),
    meta: [`${fact(e, "Points de vie")} PV`, `Taille ${(fact(e, "Taille") ?? "").toLowerCase()}`, fact(e, "Vitesse")].join(" · "),
  }));
}

/** Half-elves and half-orcs also use the feats of the ancestry they descend from. */
const HERITAGE_ANCESTRIES: Record<string, string> = { aiuvarin: "elfe", dromaar: "orc" };

export function heritages(ancestryOptions: AncestryOption[], above = false): HeritageOption[] {
  const ancestryOf = new Map<string, string>();
  for (const a of entries("ancestries")) for (const r of a.related) if (r.collection === "heritages") for (const id of r.ids) ancestryOf.set(id, a.id);
  const linked = new Set(ancestryOptions.flatMap((a) => a.feats));
  // The feats of versatile heritages are not linked to them in the data: matched by trait, or by name in their text.
  const loose = entries("feats")
    .filter((f) => (above ? (f.level ?? 0) > 1 : f.level === 1) && fact(f, "Catégorie") === "Ascendance" && !linked.has(f.id))
    .map((f) => ({ id: f.id, traits: f.traits, text: normalize([f.name.value, fact(f, "Prérequis"), plainText(f.description.value)].join(" ")) }));
  return entries("heritages").filter((e) => ancestryOf.has(e.id) || e.filters.ancestry?.includes("Polyvalent")).map((e) => {
    const ancestry = ancestryOf.get(e.id);
    const name = normalize(e.name.value);
    const borrowed = ancestryOptions.find((a) => a.id === HERITAGE_ANCESTRIES[e.id])?.feats ?? [];
    const own = ancestry ? [] : loose.filter((f) => f.traits.includes(e.id) || f.text.includes(name)).map((f) => f.id);
    return { ...option(e, 230), ...gifts([e]), ancestry, feats: [...new Set([...own, ...borrowed])], ...(!ancestry && { meta: "Héritage polyvalent" }) };
  });
}

function backgrounds(): BackgroundOption[] {
  return entries("backgrounds").map((e) => {
    const skills = linkedSkills(factHtml(e, "Compétences") ?? "");
    const feat = /href="\/dons\/([a-z0-9-]+)\/"/.exec(factHtml(e, "Don") ?? "")?.[1];
    const boosts = fact(e, "Primes de caractéristique") ?? "";
    return {
      ...option(e, 140),
      slots: parseSlots(boosts),
      skills,
      skillPicks: !skills.length && /qualifié/.test(stripTags(e.description.value)) ? 1 : 0,
      lore: fact(e, "Connaissance"),
      feat,
      meta: [boosts.replace(/,\s*$/, ""), fact(e, "Compétences")].filter(Boolean).join(" · "),
    };
  });
}

/** « Vous pouvez choisir ce don plusieurs fois », in its various wordings. */
const REPEATABLE = /(prendre|choisir|sélectionner) (ce don|Déflagration élémentaire améliorée)[^.]{0,20}(plusieurs (fois|reprises)|(plus d['’]une|deuxième|seconde|nouvelle|deux|trois|quatre|cinq) fois)/;

/** Feats of level 1, or above; `ids` are kept whatever their category. */
export function feats(ids: Set<string>, above = false): FeatOption[] {
  const open = above ? ["Général", "Compétence", "Archétype"] : ["Général", "Compétence", "Ascendance"];
  return entries("feats")
    .filter((e) => (above ? (e.level ?? 0) > 1 : ids.has(e.id) || e.level === 1) && (ids.has(e.id) || open.includes(fact(e, "Catégorie") ?? "")))
    .map((e) => {
      const prerequisites = fact(e, "Prérequis");
      return {
        ...option(e, above ? 90 : 170),
        level: e.level ?? 1,        category: fact(e, "Catégorie") ?? "",
        cost: e.actionCost,
        prerequisites,
        ...(prerequisites && { meta: `Prérequis : ${prerequisites}` }),
        ...archetypeFacts(e),
        ...(REPEATABLE.test(e.description.value) && { repeatable: true as const }),
      };
    });
}

/** Rank 1 spells and cantrips, or higher ranks, that belong to a tradition (class-only cantrips come with their class choice). */
export function spells(above = false): SpellOption[] {
  const wanted = (e: Entry) => (above ? e.filters.type?.includes("Sort") && (e.level ?? 0) > 1 : e.filters.type?.includes("Tour de magie") || (e.filters.type?.includes("Sort") && e.level === 1));
  return entries("spells")
    .filter((e) => e.filters.tradition?.length && wanted(e))
    .map((e) => ({
      ...option(e, above ? 90 : 130),
      rank: e.level ?? 1,
      cantrip: e.filters.type.includes("Tour de magie"),
      traditions: e.filters.tradition as Tradition[],
      cost: e.actionCost,
    }));
}

function weapon(e: Entry): ItemOption["weapon"] {
  const category = WEAPON_CATEGORIES[fact(e, "Catégorie") ?? ""];
  const damage = fact(e, "Dégâts");
  if (!category || !damage) return undefined;
  const group = fact(e, "Groupe") ?? "";
  // Crossbows share the group of bows, but go with firearms for proficiency.
  const special = group === "Bombe" ? "bomb" : group === "Arme à feu" || /^arbal/.test(e.id) ? "firearm" : undefined;
  const has = (id: string) => e.traits.includes(id);
  const range = fact(e, "Facteur de portée");
  const thrown = e.traits.find((t) => /^jet(-|$)/.test(t));
  const thrownRange = thrown && /\(([\d,]+) ?m\)/.exec(traitName(thrown))?.[1];
  return {
    category,
    group,
    special,
    damage,
    range: range ?? (thrownRange ? `${thrownRange} m` : undefined),
    ranged: range !== undefined,
    thrown: thrown !== undefined,
    finesse: has("finesse"),
    agile: has("agile"),
    propulsive: has("propulsif"),
    traits: e.traits.map(traitName),
  };
}

const ITEM_KINDS: Record<string, ItemOption["kind"]> = {
  Arme: "weapon",
  Armure: "armor",
  Bouclier: "shield",
  Équipement: "gear",
  Consommable: "gear",
  Munition: "gear",
  Contenant: "gear",
  Kit: "gear",
};

/** Everything a new character can afford. */
function items(): ItemOption[] {
  return entries("equipment").flatMap((e): ItemOption[] => {
    const kind = ITEM_KINDS[e.filters.type?.[0] ?? ""];
    const price = parsePrice(fact(e, "Prix"));
    if (!kind || price === null || price > MAX_PRICE || (e.level ?? 0) > 1) return [];
    const base = { ...option(e, 0), kind, price, bulk: parseBulk(fact(e, "Encombrement")) };
    const ac = Number(fact(e, "Bonus à la CA") ?? 0);
    if (kind === "weapon") {
      const w = weapon(e);
      return w ? [{ ...base, weapon: w, meta: [w.damage, w.range, ...w.traits].filter(Boolean).join(" · ") }] : [];
    }
    if (kind === "armor") {
      const category = ARMOR_CATEGORIES[fact(e, "Catégorie") ?? ""];
      if (!category) return [];
      const dex = fact(e, "Dex max");
      const armor = {
        category,
        ac,
        dexCap: dex === undefined ? null : Number(dex),
        checkPenalty: Number(fact(e, "Malus aux tests") ?? 0),
        speedPenalty: parseMetres(fact(e, "Malus de vitesse")),
        strength: Number(fact(e, "Force") ?? 0),
        flexible: e.traits.includes("souple"),
        noisy: e.traits.includes("bruyante"),
      };
      return [{ ...base, armor, meta: [fact(e, "Catégorie"), `CA +${ac}`, dex && `Dex max ${dex}`].filter(Boolean).join(" · ") }];
    }
    if (kind === "shield") {
      const shield = { ac, hardness: Number(fact(e, "Solidité") ?? 0), hp: fact(e, "Points de vie") ?? "" };
      return [{ ...base, shield, meta: `CA +${ac} levé · Solidité ${shield.hardness}` }];
    }
    return [base];
  });
}

const deities = (): DeityOption[] =>
  entries("deities")
    .map((e) => ({ id: e.id, name: e.name.value, skill: linkedSkills(factHtml(e, "Compétence divine") ?? "")[0], weapons: linkedItems(factHtml(e, "Arme de prédilection") ?? "") }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

const skills = (): SkillDef[] =>
  entries("skills").map((e) => ({ id: e.id, name: e.name.value, attribute: parseAttributes(fact(e, "Caractéristique") ?? "")[0] }));

export function buildData(): BuilderData {
  const skillDefs = skills();
  const ancestryOptions = ancestries();
  const heritageOptions = heritages(ancestryOptions);
  const classes = buildClasses(skillDefs);
  const backgroundOptions = backgrounds();
  const featIds = new Set([
    ...[...ancestryOptions, ...heritageOptions, ...classes].flatMap((o) => o.feats),
    ...backgroundOptions.flatMap((b) => b.feat ?? []),
  ]);
  return {
    ancestries: ancestryOptions,
    heritages: heritageOptions,
    backgrounds: backgroundOptions,
    classes,
    feats: feats(featIds),
    spells: spells(),
    items: items(),
    deities: deities(),
    skills: skillDefs,
  };
}
