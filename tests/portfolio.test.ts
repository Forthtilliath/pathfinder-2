import { describe, expect, it } from "vitest";
import { emptyDraft } from "../src/lib/builder/draft.ts";
import { asCopies, exportCharacters, exportFileName, MAX_FILE_BYTES, MAX_FILE_CHARACTERS, parseFile } from "../src/lib/builder/exchange.ts";
import {
  type CharacterStorage,
  deleteCharacter,
  duplicate,
  isCharacterId,
  migrateLegacyDraft,
  newCharacter,
  readCharacter,
  readPortfolio,
  type SavedCharacter,
  writeCharacter,
  writeCharacters,
} from "../src/lib/builder/portfolio.ts";

/** In-memory storage; `limit` is the number of entries it accepts. */
function memoryStorage(entries: Record<string, string> = {}, limit = Infinity): CharacterStorage & { map: Map<string, string> } {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (!map.has(k) && map.size >= limit) throw new Error("QuotaExceededError");
      map.set(k, v);
    },
    removeItem: (k) => void map.delete(k),
  };
}

const character = (name: string, updatedAt = "2026-12-27T10:00:00.000Z"): SavedCharacter => ({ ...newCharacter({ ...emptyDraft(), name }), updatedAt });

describe("saved characters", () => {
  it("keeps several characters, last changed first", () => {
    const storage = memoryStorage({ theme: "dark" });
    const old = character("Harsk", "2026-12-01T10:00:00.000Z");
    const recent = character("Kyra");
    for (const c of [old, recent]) writeCharacter(storage, c);
    expect(readPortfolio(storage)).toEqual({ characters: [recent, old], unreadable: [] });
    deleteCharacter(storage, recent.id);
    expect(readPortfolio(storage).characters).toEqual([old]);
    expect(readCharacter(storage, recent.id)).toBeNull();
    expect(storage.getItem("theme")).toBe("dark");
  });

  it("isolates a damaged entry", () => {
    const kyra = character("Kyra");
    const storage = memoryStorage({ "pf2-personnage:0123456789abcdef": "{", [`pf2-personnage:fedcba9876543210`]: JSON.stringify(kyra) });
    writeCharacter(storage, kyra);
    expect(readPortfolio(storage)).toEqual({ characters: [kyra], unreadable: ["0123456789abcdef", "fedcba9876543210"] });
  });

  it("duplicates under another id and name, within the limit", () => {
    const original = character("K".repeat(60));
    const copy = duplicate(original);
    expect(isCharacterId(copy.id)).toBe(true);
    expect(copy.id).not.toBe(original.id);
    expect(copy.draft.name).toBe(`${"K".repeat(52)} (copie)`);
    expect(duplicate(character("")).draft.name).toBe("");
  });

  it("moves the single draft of the first version, leaves an unreadable one in place", () => {
    const storage = memoryStorage({ "pf2-personnage": JSON.stringify({ ...emptyDraft(), name: "Brunhild" }) });
    migrateLegacyDraft(storage);
    migrateLegacyDraft(storage);
    expect(readPortfolio(storage).characters.map((c) => c.draft.name)).toEqual(["Brunhild"]);
    expect(storage.getItem("pf2-personnage")).toBeNull();

    const damaged = memoryStorage({ "pf2-personnage": "{" });
    migrateLegacyDraft(damaged);
    expect([...damaged.map]).toEqual([["pf2-personnage", "{"]]);
  });

  it("stores a whole import or nothing", () => {
    const here = character("Kyra");
    const storage = memoryStorage({}, 2);
    writeCharacter(storage, here);
    const before = [...storage.map];
    const changed = { ...here, draft: { ...here.draft, name: "Kyra II" } };
    expect(() => writeCharacters(storage, [changed, character("Harsk"), character("Merisiel")])).toThrow();
    expect([...storage.map]).toEqual(before);
  });
});

describe("character files", () => {
  const file = (changes: object) => JSON.stringify({ ...JSON.parse(exportCharacters([character("Kyra")])), ...changes });

  it("reads back what it exports, without unknown keys", () => {
    const characters = [character("Kyra"), character("Harsk")];
    expect(parseFile(exportCharacters(characters))).toEqual({ ok: true, characters });
    const extra = file({ characters: [{ ...characters[0], admin: true, draft: { ...characters[0].draft, html: "<script>" } }] });
    expect(parseFile(extra)).toEqual({ ok: true, characters: [characters[0]] });
  });

  const good = character("Kyra");
  it.each([
    ["not JSON", "{", /JSON valide/],
    ["another file", "[]", /pas une sauvegarde/],
    ["null", "null", /pas une sauvegarde/],
    ["another version", file({ version: 2 }), /autre version/],
    ["no character", file({ characters: [] }), /aucun personnage/],
    ["too many", file({ characters: Array(MAX_FILE_CHARACTERS + 1).fill(good) }), /plus de 200/],
    ["too big", " ".repeat(MAX_FILE_BYTES + 1), /trop gros/],
    ["one bad character", file({ characters: [good, { ...good, draft: { ...good.draft, name: 3 } }] }), /n° 2 .* rien n'a été importé/],
    ["bad id", file({ characters: [{ ...good, id: "../x" }] }), /n° 1/],
    ["bad date", file({ characters: [{ ...good, updatedAt: "2026-99-99T10:00:00.000Z" }] }), /n° 1/],
    ["same character twice", file({ characters: [good, good] }), /deux fois/],
  ])("refuses the whole file: %s", (_label, text, error) => {
    const result = parseFile(text);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(error);
  });

  it("copies under new ids and names the file", () => {
    const [copy] = asCopies([good]);
    expect(copy).toEqual({ ...good, id: copy.id });
    expect(copy.id).not.toBe(good.id);
    expect(exportFileName([good])).toBe("kyra-pathfinder-2.json");
    expect(exportFileName([good, copy])).toMatch(/^personnages-pathfinder-2-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe("notes by level", () => {
  const file = (draft: object) => JSON.stringify({ ...JSON.parse(exportCharacters([character("Kyra")])), characters: [{ ...character("Kyra"), draft }] });

  it("accepts a character saved before they existed", () => {
    const older: Partial<ReturnType<typeof emptyDraft>> = emptyDraft();
    delete older.journal;
    const result = parseFile(file(older));
    expect(result.ok && result.characters[0].draft.journal).toEqual({});
  });

  it("refuses the whole file for one bad note", () => {
    for (const journal of [{ 0: "x" }, { 21: "x" }, { a: "x" }, { 1: 3 }, { 1: "x".repeat(1001) }, [], "x", null]) expect(parseFile(file({ ...emptyDraft(), journal })).ok, JSON.stringify(journal)?.slice(0, 30)).toBe(false);
    expect(parseFile(file({ ...emptyDraft(), journal: { 1: "Une taverne.", 20: "Un dieu." } })).ok).toBe(true);
  });
});
