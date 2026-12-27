/** Reads the French facts and texts of the imported entries into numbers the builder can compute with. */
import { parseItem, RANKS } from "../class-stats.ts";
import { attributeByName } from "./attributes.ts";
import type { ArmorCategory, Attribute, ClassChoice, RankValue, Tradition, WeaponCategory } from "./types.ts";

export const stripTags = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "7,5 m" → 7.5; "–1,5 m" → -1.5. */
export function parseMetres(value: string | undefined): number {
  const m = /([-–−]?)\s*(\d+(?:,\d+)?)/.exec(value ?? "");
  return m ? Number(m[2].replace(",", ".")) * (m[1] ? -1 : 1) : 0;
}

const COINS: Record<string, number> = { pc: 1, pa: 10, po: 100, pp: 1000 };

/** Price in copper pieces, null when the item is not sold. */
export function parsePrice(value: string | undefined): number | null {
  const m = /(\d[\d\s]*)\s*(pc|pa|po|pp)\b/.exec(value ?? "");
  return m ? Number(m[1].replace(/\s/g, "")) * COINS[m[2]] : null;
}

/** Bulk in tenths: "L" is 1, "2" is 20, "—" is 0. */
export const parseBulk = (value: string | undefined): number => (value === "L" ? 1 : /^\d+$/.test(value ?? "") ? Number(value) * 10 : 0);

export function parseRank(value: string | undefined): RankValue {
  const i = RANKS.findIndex((r) => r === value?.trim());
  return i > 0 ? (Math.min(i, 2) as RankValue) : 0;
}

/** Items of a "label : rank ; label : rank" fact, by lowercase label. */
export function rankMap(value: string): Map<string, RankValue> {
  const separator = value.includes(" ; ") ? " ; " : ", ";
  return new Map(
    stripTags(value)
      .split(separator)
      .map(parseItem)
      .map((i) => [i.html.toLowerCase(), parseRank(i.rank)]),
  );
}

export const ARMOR_CATEGORIES: Record<string, ArmorCategory> = {
  "sans armure": "unarmored",
  légère: "light",
  intermédiaire: "medium",
  lourde: "heavy",
};
export const WEAPON_CATEGORIES: Record<string, WeaponCategory> = { simple: "simple", "de guerre": "martial", évoluée: "advanced" };

/** Skill ids linked in a text, in order. */
export const linkedSkills = (html: string): string[] => [
  ...new Set([...html.matchAll(/href="\/competences\/([a-z0-9-]+)\/"/g)].map((m) => m[1])),
];

/** Equipment linked in a text, in order. */
export const linkedItems = (html: string): { id: string; name: string }[] =>
  [...html.matchAll(/href="\/equipement\/([a-z0-9-]+)\/"[^>]*>([^<]*)</g)].map(([, id, name]) => ({ id, name }));

const SKILL_LABEL = /Compétences? (?:de lignage|d['’]ordre|du patron|de mystère)/;
const SKILL_SENTENCE = /(?:qualifié|entraîné) en(?: une)?/g;
const OPEN_PICK = /^\s*(?:une )?(?:autre )?compétence|une (?:autre )?(?:compétence|des compétences)/;

/**
 * Skills granted by a class choice. Reads the list right after each
 * introduction; "X ou Y" and "une compétence de votre choix" become open picks.
 */
export function grantedSkills(text: string, names: Map<string, string>): { skills: string[]; skillPicks: number } {
  const alternatives = [...names.keys()].sort((a, b) => b.length - a.length).join("|");
  const list = new RegExp(`^\\s*(${alternatives})(?![a-zà-ÿ])((?:\\s*(?:,|et|ou)(?: en)?\\s*(?:${alternatives})(?![a-zà-ÿ]))*)`);
  const skills = new Set<string>();
  let skillPicks = 0;
  // A labelled line holds them all; the variants listed further down (dragon types…) are not granted together.
  const label = SKILL_LABEL.exec(text);
  for (const intro of label ? [label] : text.matchAll(SKILL_SENTENCE)) {
    const rest = text.slice(intro.index + intro[0].length);
    const m = list.exec(rest);
    if (!m) {
      if (OPEN_PICK.test(rest.slice(0, 40)) || (/ une$/.test(intro[0]) && /^ (?:autre )?compétence/.test(rest))) skillPicks++;
      continue;
    }
    if (/\bou\b/.test(m[2])) {
      skillPicks++;
      continue;
    }
    for (const name of [m[1], ...(m[2].match(new RegExp(alternatives, "g")) ?? [])]) skills.add(names.get(name)!);
    if (/^\s*et une (?:autre |des )?compétence/.test(rest.slice(m[0].length))) skillPicks++;
  }
  return { skills: [...skills], skillPicks };
}

const TRADITION_WORDS: Record<string, Tradition> = {
  arcanique: "Arcanique",
  divine: "Divine",
  occulte: "Occulte",
  primordiale: "Primordial",
  primordial: "Primordial",
};

/** Tradition given by a bloodline, patron or eidolon; undefined when it is left to the player. */
export function parseTradition(text: string): Tradition | undefined {
  // First label only: "Tradition variable" is followed by one line per variant.
  const m = /(?:Tradition|Liste de sorts?|Compétence de sort) ([a-zà-ÿ]+)/.exec(text);
  return m ? TRADITION_WORDS[m[1]] : undefined;
}

export function parseKeyAttribute(text: string): Pick<ClassChoice, "keyAttribute" | "extraKeyAttribute"> {
  const names = "Force|Dextérité|Constitution|Intelligence|Sagesse|Charisme";
  const find = (pattern: string): Attribute | undefined => {
    const m = new RegExp(pattern.replace("ATTRIBUTE", `(?:l['’]|la |le )?(${names})`)).exec(text);
    return m ? attributeByName(m[1]) : undefined;
  };
  const keyAttribute = find("attribut essentiel est ATTRIBUTE");
  const extraKeyAttribute = find("pouvez choisir ATTRIBUTE comme attribut essentiel");
  return { ...(keyAttribute && { keyAttribute }), ...(extraKeyAttribute && { extraKeyAttribute }) };
}
