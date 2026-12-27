/** Attribute names and the parsing of the boosts printed on ancestries and backgrounds. */
import { ATTRIBUTES, type Attribute, type Slot } from "./types.ts";

export const ATTRIBUTE_NAMES: Record<Attribute, string> = {
  str: "Force",
  dex: "Dextérité",
  con: "Constitution",
  int: "Intelligence",
  wis: "Sagesse",
  cha: "Charisme",
};

export const ATTRIBUTE_SHORT: Record<Attribute, string> = { str: "For", dex: "Dex", con: "Con", int: "Int", wis: "Sag", cha: "Cha" };

const BY_NAME = new Map(ATTRIBUTES.map((a) => [ATTRIBUTE_NAMES[a], a]));

export const attributeByName = (name: string): Attribute | undefined => BY_NAME.get(name.trim());

/** "Dextérité ou Sagesse" → ["dex", "wis"]. Unknown names are left out. */
export const parseAttributes = (value: string): Attribute[] => value.split(" ou ").flatMap((name) => attributeByName(name) ?? []);

/** "Force ou Sagesse, libre" → one restricted slot and one open slot. Empty parts are data leftovers. */
export function parseSlots(value: string): Slot[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part === "libre" ? [...ATTRIBUTES] : parseAttributes(part)))
    .filter((slot) => slot.length > 0);
}

export const signed = (n: number): string => (n < 0 ? `-${-n}` : `+${n}`);
