/**
 * City suggestions for stall setup. Server only: it reads cities.json (about 2.5 MB), so keep it
 * out of client components. Data: GeoNames cities5000, CC-BY 4.0 (see ATTRIBUTION.md).
 */
import raw from "./cities.json" with { type: "json" };
import { parseStallCountry } from "./countries";

type Row = [name: string, area: string, population: number, ascii?: string];
const DATA = raw as unknown as Record<string, Row[]>;

export interface PlaceSuggestion {
  /** What gets saved in the location box, such as "Leeds, England". */
  label: string;
  name: string;
  area: string;
}

export const PLACE_LIMIT = 8;
export const PLACE_MIN_CHARS = 2;

export function normalizePlace(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

interface Prepared {
  rows: Row[];
  keys: string[];
}
const cache = new Map<string, Prepared>();

function prepared(code: string): Prepared {
  let hit = cache.get(code);
  if (!hit) {
    const rows = DATA[code] ?? [];
    hit = { rows, keys: rows.map((r) => normalizePlace(r[3] || r[0])) };
    cache.set(code, hit);
  }
  return hit;
}

/**
 * Cities in one country that match what was typed. Ranked: exact name, then names that start with
 * the text, then names with a word that starts with it ("york" finds "New York City"). Inside each
 * group the bigger place comes first. Returns [] for an unknown country or text under 2 letters.
 */
export function searchPlaces(country: unknown, query: unknown, limit = PLACE_LIMIT): PlaceSuggestion[] {
  const code = parseStallCountry(country);
  const q = typeof query === "string" ? normalizePlace(query.slice(0, 60)) : "";
  if (!code || q.length < PLACE_MIN_CHARS) return [];
  const { rows, keys } = prepared(code);
  const tiers: Row[][] = [[], [], []];
  const max = Math.max(1, Math.min(limit, PLACE_LIMIT));
  for (let i = 0; i < rows.length; i++) {
    const key = keys[i];
    const tier = key === q ? 0 : key.startsWith(q) ? 1 : key.includes(` ${q}`) ? 2 : -1;
    // Rows are already sorted by population, so each tier stays in order.
    if (tier >= 0 && tiers[tier].length < max) tiers[tier].push(rows[i]);
    if (tiers[0].length + tiers[1].length >= max) break;
  }
  const out: PlaceSuggestion[] = [];
  const seen = new Set<string>();
  for (const [name, area] of tiers.flat()) {
    const label = area ? `${name}, ${area}` : name;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, name, area });
    if (out.length >= max) break;
  }
  return out;
}
