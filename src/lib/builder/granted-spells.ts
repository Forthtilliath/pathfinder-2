/** Build-time only: the spells a class option gives on top of those the player picks, read from its text. */
import { entries } from "../data.ts";
import { normalize } from "../normalize.ts";
import { stripTags } from "./parse.ts";
import type { GrantedSpell } from "./types.ts";

/** Lists where each rank names one spell, all of them given. A wizard's curriculum is not one: the player picks in it. */
const TITLES = /<strong>(?:Sorts d[^<]{0,12}apparition|Legs d['’]ensorceleur|Sorts accordés)[\s:]*<\/strong>/i;
const LABEL = /(tours? de magie|\b[1-9](?:er?|e))(?=\s|:|<|$)/gi;

let byName: Map<string, string> | undefined;
let byId: Map<string, string> | undefined;

function spellName(html: string): string | undefined {
  byId ??= new Map(entries("spells").map((s) => [s.id, s.name.value]));
  byName ??= new Map(entries("spells").map((s) => [normalize(s.name.value), s.name.value]));
  const linked = /href="\/sorts\/([^/"]+)\/"/.exec(html)?.[1];
  if (linked) return byId.get(linked);
  // A few spells are named without a link, or are missing from the data. "voir…" points to another choice.
  const text = stripTags(html).replace(/^[\s:]+|[\s,;.]+$/g, "");
  return byName.get(normalize(text)) ?? (/^\p{Lu}[\p{L}\s'’-]{2,39}$/u.test(text) ? text : undefined);
}

export function grantedSpells(html: string): GrantedSpell[] {
  const title = TITLES.exec(html);
  if (!title) return [];
  const rest = html.slice(title.index + title[0].length);
  const inList = /^\s*(<\/p>)?\s*<ul>/.test(rest);
  const section = rest.slice(0, rest.search(inList ? /<\/ul>/ : /<\/p>/));
  const labels = [...section.matchAll(LABEL)];
  return labels.flatMap((label, i) => {
    const name = spellName(section.slice(label.index + label[0].length, labels[i + 1]?.index));
    return name ? [{ rank: /^t/i.test(label[0]) ? 0 : parseInt(label[0], 10), name }] : [];
  });
}
