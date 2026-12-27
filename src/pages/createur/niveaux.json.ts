import type { APIRoute } from "astro";
import { buildData } from "../../lib/builder/build-data";
import { buildLevelData } from "../../lib/builder/build-levels";

/** Feats and spells above level 1, fetched when a character gains a level. */
export const GET: APIRoute = () => new Response(JSON.stringify(buildLevelData(buildData().ancestries)));