/** Build-time only: the feats a heritage, a class or a class option gives without a choice, read from their text. */
import { findEntry } from "../data.ts";
import type { Entry } from "../types.ts";
import type { Gifts } from "./types.ts";

/** Feats to pick on top of the normal ones: the texts word each of these differently. */
export const OPEN_FEATS: Record<string, number> = {
  "heritages/humain-polyvalent": 1,
  "heritages/tanuki-placide": 1,
  "heritages/automate-tout-juste-cree": 1,
  "classFeatures/instinct-de-la-furie": 1,
  "classFeatures/ecole-de-la-theorie-magique-unifiee": 1,
  "classFeatures/experimentation-mutamagique": 1,
  "classFeatures/voix-de-la-nature": 1,
  "classFeatures/don-d-evolution": 1,
  "classFeatures/impulsions": 2,
};

// Feat links become [[id]] before the search. "Vous obtenez le don X et Y", or a line of its own: "Don de muse X".
const GIVEN = /(?:\b(?:obtenez|gagnez|recevez)\b[^.[\]]{0,60}\bdons?\b[^.[\]]{0,30}|\bDon d(?:e |['’])(?:muse|druide|oracle)\s*)((?:\[\[[a-z0-9-]+\]\](?:\s*(?:et|,)\s*|[^.[\]]{0,40}\bdons?\b[^.[\]]{0,25})?)+)/g;
const CONDITION = /^\s*(si|lorsque|quand|chaque fois|à chaque fois)\b|\ben (prenant|choisissant)\b/i;

/** `level` is absent when the text does not say when the feat comes. */
function givenIds(html: string): { id: string; level?: number }[] {
  const text = html
    .replace(/<a href="\/dons\/([^/"]+)\/"[^>]*>[^<]*<\/a>/g, "[[$1]]")
    .replace(/<\/(p|li|h\d)>/g, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  return text.split(/\.\s/).flatMap((sentence) => {
    if (CONDITION.test(sentence)) return [];
    // "même si…": given early, whatever the level of the feat.
    const stated = /\bniveau (\d+)/.exec(sentence)?.[1] ?? (/même si/.test(sentence) ? 1 : undefined);
    const level = stated === undefined ? undefined : Number(stated);
    return [...sentence.matchAll(GIVEN)].flatMap((m) => [...m[1].matchAll(/\[\[([a-z0-9-]+)\]\]/g)].map((id) => ({ id: id[1], level })));
  });
}

/** What these entries give together, each feat once. */
export function gifts(list: Entry[]): { gifts?: Gifts } {
  const feats = new Map<string, { id: string; name: string; level: number }>();
  for (const e of list) {
    for (const { id, level } of givenIds(e.description.value)) {
      const feat = findEntry("feats", id);
      if (feat && !feats.has(id)) feats.set(id, { id, name: feat.name.value, level: level ?? feat.level ?? 1 });
    }
  }
  // The rogue's table has a skill feat from level 1.
  const early = list.filter((e) => e.progression?.some((p) => p.level === 1 && p.items.some((i) => i.href === "/dons-de-competence/"))).length;
  const open = early + list.reduce((n, e) => n + (OPEN_FEATS[`${e.collection}/${e.id}`] ?? 0), 0);
  return feats.size || open ? { gifts: { feats: [...feats.values()], open } } : {};
}
