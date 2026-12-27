import type { APIRoute } from "astro";
import { buildData } from "../../lib/builder/build-data";

/** Level 1 options and their numbers, fetched by the character builder. */
export const GET: APIRoute = () => new Response(JSON.stringify(buildData()));
