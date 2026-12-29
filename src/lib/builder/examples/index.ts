/**
 * Example characters, to look at or to start from. Only common options: no GM has to agree first.
 * Feats with a permanent bonus the sheet does not add (Robustesse, Vélocité…) are left out. The monk's speed is in their notes.
 */
import { CASTERS } from "./casters.ts";
import type { Example } from "./example.ts";
import { MARTIALS } from "./martials.ts";
import { MULTICLASSED } from "./multiclassed.ts";

export type { Example };
export const EXAMPLES: Example[] = [...MARTIALS, ...CASTERS, ...MULTICLASSED];

export const findExample = (id: string): Example | undefined => EXAMPLES.find((e) => e.id === id);
