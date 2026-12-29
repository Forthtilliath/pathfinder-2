/**
 * Character files (JSON), to keep a copy or move to another device. A file is
 * checked entirely before anything is stored: one anomaly and all of it is refused.
 */
import { slugify } from "../normalize.ts";
import { newId, parseCharacter, type SavedCharacter } from "./portfolio.ts";

const FORMAT = "pf2-personnages";
const VERSION = 1;
/** Room for the notes of 20 levels in every character. */
export const MAX_FILE_BYTES = 6_000_000;
export const MAX_FILE_CHARACTERS = 200;

export type ImportResult = { ok: true; characters: SavedCharacter[] } | { ok: false; error: string };

export const exportCharacters = (characters: SavedCharacter[]): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), characters }, null, 2);

export function exportFileName(characters: SavedCharacter[]): string {
  if (characters.length === 1) return `${slugify(characters[0].draft.name) || "personnage"}-pathfinder-2.json`;
  return `personnages-pathfinder-2-${new Date().toISOString().slice(0, 10)}.json`;
}

const refuse = (error: string): ImportResult => ({ ok: false, error });

/** Reads the text of a character file, without storing anything. */
export function parseFile(text: string): ImportResult {
  if (text.length > MAX_FILE_BYTES) return refuse("Ce fichier est trop gros pour être une sauvegarde de personnages.");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return refuse("Ce fichier est illisible : ce n'est pas du JSON valide.");
  }
  const file = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  if (file.format !== FORMAT) return refuse("Ce fichier n'est pas une sauvegarde de personnages de ce site.");
  if (file.version !== VERSION) return refuse("Ce fichier vient d'une autre version du site et ne peut pas être lu ici.");
  if (!Array.isArray(file.characters) || file.characters.length === 0) return refuse("Ce fichier ne contient aucun personnage.");
  if (file.characters.length > MAX_FILE_CHARACTERS) return refuse(`Ce fichier contient plus de ${MAX_FILE_CHARACTERS} personnages.`);

  const characters: SavedCharacter[] = [];
  for (const [i, raw] of file.characters.entries()) {
    const character = parseCharacter(raw);
    if (!character) return refuse(`Le personnage n° ${i + 1} du fichier est invalide : rien n'a été importé.`);
    characters.push(character);
  }
  if (new Set(characters.map((c) => c.id)).size !== characters.length) return refuse("Ce fichier contient deux fois le même personnage : rien n'a été importé.");
  return { ok: true, characters };
}

/** Same characters under new ids, to keep the ones already here. */
export const asCopies = (characters: SavedCharacter[]): SavedCharacter[] => characters.map((c) => ({ ...c, id: newId() }));
