/** Build-time only: reads an imported entry as a builder option. */
import { COLLECTION_BY_NAME } from "../collections.ts";
import { findEntry, plainText } from "../data.ts";
import type { Entry } from "../types.ts";
import { stripTags } from "./parse.ts";
import type { Option } from "./types.ts";

export const factHtml = (e: Entry, label: string): string | undefined => e.facts.find((f) => f.label === label)?.value.value;
export const fact = (e: Entry, label: string): string | undefined => {
  const html = factHtml(e, label);
  return html === undefined ? undefined : stripTags(html);
};

function excerpt(html: string, max: number): string {
  const text = plainText(html);
  return text.length > max ? `${text.slice(0, max).replace(/[\s,;:.]+\S*$/, "")}…` : text;
}

export function option(e: Entry, excerptLength = 170): Option {
  return {
    id: e.id,
    name: e.name.value,
    path: `${COLLECTION_BY_NAME[e.collection].path}/${e.id}`,
    rarity: e.rarity,
    ...(excerptLength > 0 && e.description.value && { excerpt: excerpt(e.description.value, excerptLength) }),
  };
}

const levelOne = (ids: string[]): string[] => ids.filter((id) => findEntry("feats", id)?.level === 1);
export const relatedFeats = (e: Entry): string[] => levelOne(e.related.filter((r) => r.collection === "feats").flatMap((r) => r.ids));
