/** Build-time only: the data of levels 2 to 20, in its own file so that new characters do not download it. */
import { entries } from "../data.ts";
import { feats, heritages, spells } from "./build-data.ts";
import { relatedFeats } from "./entry-options.ts";
import type { AncestryOption, LevelData } from "./types.ts";

export function buildLevelData(ancestries: AncestryOption[]): LevelData {
  const byId = (collection: "classes" | "ancestries") => Object.fromEntries(entries(collection).map((e) => [e.id, relatedFeats(e, true)]));
  const classFeats = byId("classes");
  const ancestryFeats = byId("ancestries");
  const above = ancestries.map((a) => ({ ...a, feats: ancestryFeats[a.id] ?? [] }));
  const heritageFeats = Object.fromEntries(heritages(above, true).flatMap((h) => (h.feats.length ? [[h.id, h.feats]] : [])));
  const ids = new Set([classFeats, ancestryFeats, heritageFeats].flatMap((o) => Object.values(o).flat()));
  return { feats: feats(ids, true), spells: spells(true), classFeats, ancestryFeats, heritageFeats };
}