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
    .replace(/[*%_\\"(),]/g, " ")
    .slice(0, SEARCH_MAX_CHARS * 2)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX_CHARS)
    .trim();
  if (text.length < SEARCH_MIN_CHARS) return [];
  return text.split(" ").filter(Boolean).slice(0, MAX_WORDS).map((w) => w.slice(0, MAX_WORD_CHARS));
}

/** One word as a "contains" pattern for the database, quoted for a PostgREST or-filter. */
export function containsFilterValue(word: string): string {
  // Words are already free of %, _, backslash and quotes; escape them anyway so this stays safe on its own.
  const escaped = word.replace(/[\\%_]/g, (c) => `\\${c}`);
  const quoted = `%${escaped}%`.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${quoted}"`;
}

/** The or-filter that matches a word in the product name or brand. */
export function wordFilter(word: string): string {
  const value = containsFilterValue(word);
  return `name.ilike.${value},brand.ilike.${value}`;
}
