/** Build-time only: the archetypes a feat belongs to, and the feats it lets the player pick. */
import { entries } from "../data.ts";
import type { Entry } from "../types.ts";
import { fact } from "./entry-options.ts";
import { stripTags } from "./parse.ts";
import type { FeatOption } from "./types.ts";

const linkedIds = (html: string, folder: "dons" | "archetypes"): string[] => [...html.matchAll(new RegExp(`href="/${folder}/([a-z0-9-]+)/`, "g"))].map((m) => m[1]);

const archetypesOf = new Map<string, Set<string>>();
for (const a of entries("archetypes")) {
  const related = a.related.filter((r) => r.collection === "feats").flatMap((r) => r.ids);
  for (const id of [...related, ...linkedIds(a.description.value, "dons")]) archetypesOf.set(id, (archetypesOf.get(id) ?? new Set()).add(a.id));
}

// "Kinétiste (ou cinétiste)" is written "kinétiste" in the feats.
const classNames = entries("classes").map((e) => e.name.value.toLowerCase().split(/ |\(/)[0]);
/** « Vous obtenez un don de guerrier de niveau 1 ou 2 », and « un don de dévouement multiclasse » for a human feat. */
const OPENS = new RegExp(`obtenez un don d(?:e |['’])(?:dévouement multiclasse|${classNames.join("|")})(?![a-zà-ÿ])`);

export function archetypeFacts(e: Entry): Pick<FeatOption, "archetypes" | "dedication" | "opens"> {
  const category = fact(e, "Catégorie") ?? "";
  if ((e.level ?? 1) < 2 || !["Archétype", "Ascendance"].includes(category)) return {};
  const opens = OPENS.test(stripTags(e.description.value)) && { opens: 1 };
  if (category !== "Archétype") return { ...opens };
  // Feats link to their archetype at the end of their text.
  const archetypes = [...new Set([...(archetypesOf.get(e.id) ?? []), ...linkedIds(e.description.value, "archetypes")])];
  return { ...opens, ...(archetypes.length && { archetypes }), ...(e.traits.includes("devouement") && { dedication: true as const }) };
}
