/**
 * The characters kept in this browser, one storage entry each: a damaged entry
 * or a second tab never touches the other characters.
 */
import { emptyDraft, parseDraft, TEXT_LIMITS } from "./draft.ts";
import type { Draft } from "./types.ts";

export interface SavedCharacter {
  id: string;
  /** ISO date of the last change. */
  updatedAt: string;
  draft: Draft;
}

export interface Portfolio {
  /** Last changed first. */
  characters: SavedCharacter[];
  /** Ids of the entries that cannot be read. */
  unreadable: string[];
}

export type CharacterStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIX = "pf2-personnage:";
/** Single draft of the first version of the builder. */
const LEGACY_KEY = "pf2-personnage";

const ID = /^[0-9a-f]{16}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export const isCharacterId = (v: unknown): v is string => typeof v === "string" && ID.test(v);

// Not crypto.randomUUID: it is missing when the site is opened over plain http on the local network.
export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("");

/** The character, with unknown keys removed, or null when anything in it is invalid. */
export function parseCharacter(value: unknown): SavedCharacter | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, updatedAt, draft: rawDraft } = value as Record<string, unknown>;
  if (!isCharacterId(id)) return null;
  if (typeof updatedAt !== "string" || !ISO_DATE.test(updatedAt) || Number.isNaN(Date.parse(updatedAt))) return null;
  const draft = parseDraft(rawDraft);
  return draft && { id, updatedAt, draft };
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** The character, null when there is none, "unreadable" when the entry is damaged. */
export function readCharacter(storage: CharacterStorage, id: string): SavedCharacter | null | "unreadable" {
  const raw = storage.getItem(PREFIX + id);
  if (raw === null) return null;
  const character = parseCharacter(parseJson(raw));
  return character?.id === id ? character : "unreadable";
}

export function readPortfolio(storage: CharacterStorage): Portfolio {
  const characters: SavedCharacter[] = [];
  const unreadable: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    const id = key.slice(PREFIX.length);
    const character = readCharacter(storage, id);
    if (character === "unreadable") unreadable.push(id);
    else if (character) characters.push(character);
  }
  characters.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { characters, unreadable };
}

/** Throws when the browser refuses to store (private browsing, full storage). */
export function writeCharacter(storage: CharacterStorage, character: SavedCharacter): void {
  storage.setItem(PREFIX + character.id, JSON.stringify(character));
}

export const deleteCharacter = (storage: CharacterStorage, id: string): void => storage.removeItem(PREFIX + id);

/** All the characters or none: a refused write puts the previous entries back, then throws. */
export function writeCharacters(storage: CharacterStorage, characters: SavedCharacter[]): void {
  const before = characters.map((c) => [PREFIX + c.id, storage.getItem(PREFIX + c.id)] as const);
  try {
    for (const c of characters) writeCharacter(storage, c);
  } catch (error) {
    for (const [key] of before) storage.removeItem(key);
    for (const [key, raw] of before) if (raw !== null) storage.setItem(key, raw);
    throw error;
  }
}

export const newCharacter = (draft: Draft = emptyDraft()): SavedCharacter => ({ id: newId(), updatedAt: new Date().toISOString(), draft });

export function duplicate({ draft }: SavedCharacter): SavedCharacter {
  const suffix = " (copie)";
  const name = draft.name.trim();
  return newCharacter({ ...draft, name: name && name.slice(0, TEXT_LIMITS.name - suffix.length) + suffix });
}

/** Moves the single draft of the first version into the portfolio; an unreadable one is left in place. */
export function migrateLegacyDraft(storage: CharacterStorage): void {
  const raw = storage.getItem(LEGACY_KEY);
  if (raw === null) return;
  const draft = parseDraft(parseJson(raw));
  if (!draft) return;
  if (JSON.stringify(draft) !== JSON.stringify(emptyDraft())) writeCharacter(storage, newCharacter(draft));
  storage.removeItem(LEGACY_KEY);
}
