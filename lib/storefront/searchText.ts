/**
 * Turns what a shopper typed into safe search words. The text is only ever treated as plain
 * words: database wildcards, filter punctuation and control characters never reach the query.
 * Plain TypeScript so unit tests can load it.
 */

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_CHARS = 60;
const MAX_WORDS = 5;
const MAX_WORD_CHARS = 40;

/** Plain words, at most 5, at most 60 characters in total; [] when there is too little to search for. */
export function searchWords(raw: unknown): string[] {
  const text = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[*%_\\"(),{}]/g, " ")
    .slice(0, SEARCH_MAX_CHARS * 2)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX_CHARS)
    .trim();
  if (text.length < SEARCH_MIN_CHARS) return [];
  return text.split(" ").filter(Boolean).slice(0, MAX_WORDS).map((w) => w.slice(0, MAX_WORD_CHARS));
}

const WILD = "\u0001";
const ACCENT_CAPABLE = /[aeioucnszy]/;
const MAX_WILD_VARIANTS = 6;

/** "Crème" -> "Creme" (also works on already plain text). */
export function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Quotes a ready pattern (wildcards already placed) for a PostgREST or-filter. */
function quoteLike(escapedPattern: string): string {
  return `"${escapedPattern.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** One word as a "contains" pattern for the database, quoted for a PostgREST or-filter. */
export function containsFilterValue(word: string): string {
  return quoteLike(`%${escapeLike(word)}%`);
}

/**
 * The ways one typed word may appear in the text: as typed, without accents, and (for words of 4+
 * letters) with one accent-capable letter replaced by a single-character wildcard, so "creme" also
 * finds "Crème" without a database extension. Plain TypeScript, no schema or index needed.
 */
export function wordPatterns(word: string): string[] {
  const plain = stripAccents(word);
  const out = new Set<string>([word, plain]);
  if (plain.length >= 4) {
    const lower = plain.toLowerCase();
    let added = 0;
    for (let i = 0; i < lower.length && added < MAX_WILD_VARIANTS; i++) {
      if (!ACCENT_CAPABLE.test(lower[i])) continue;
      out.add(lower.slice(0, i) + WILD + lower.slice(i + 1));
      added++;
    }
  }
  return [...out];
}

function likeValue(pattern: string): string {
  const escaped = pattern
    .split(WILD)
    .map(escapeLike)
    .join(WILD)
    .replace(new RegExp(WILD, "g"), "_");
  return quoteLike(`%${escaped}%`);
}

/**
 * The or-filter that matches a word in the product name, brand, category name (the text column), description or
 * tags (an exact tag), plus products placed directly in one of `categoryIds`.
 */
export function wordFilter(word: string, opts: { categoryIds?: string[] } = {}): string {
  const parts: string[] = [];
  for (const pattern of wordPatterns(word)) {
    const value = likeValue(pattern);
    parts.push(`name.ilike.${value}`, `brand.ilike.${value}`, `category.ilike.${value}`, `description.ilike.${value}`);
  }
  const tags = new Set([word, stripAccents(word), word.toLowerCase(), word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()]);
  for (const tag of tags) parts.push(`tags.cs.{${quoteLike(tag)}}`);
  if (opts.categoryIds?.length) parts.push(`category_id.in.(${opts.categoryIds.join(",")})`);
  return parts.join(",");
}

/** Only used by the category lookup: the name of a category contains the word. */
export function nameFilter(word: string): string {
  return wordPatterns(word)
    .map((pattern) => `name.ilike.${likeValue(pattern)}`)
    .join(",");
}

/**
 * Order of a matched product list: products whose name holds every typed word come first, then the
 * rest (matched by brand, category or tag); newest first inside each group, id as the last tie-break
 * so the order is the same for every page. Accents and capitals do not matter.
 */
export function rankMatches<T extends { id: string; name: string; created_at: string }>(rows: T[], words: string[]): T[] {
  const needles = words.map((w) => stripAccents(w).toLowerCase());
  const tier = (r: T) => {
    const name = stripAccents(r.name || "").toLowerCase();
    return needles.every((n) => name.includes(n)) ? 0 : 1;
  };
  return rows
    .map((r) => ({ r, t: tier(r) }))
    .sort((a, b) => a.t - b.t || (a.r.created_at === b.r.created_at ? (a.r.id < b.r.id ? -1 : 1) : a.r.created_at < b.r.created_at ? 1 : -1))
    .map((x) => x.r);
}
