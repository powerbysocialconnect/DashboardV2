import { parseStallCountry, stallCountryName } from "./countries";

/** Other ways a seller might already have written the country inside the location text. */
const ALIASES: Record<string, string[]> = {
  GB: ["uk", "u.k.", "great britain", "britain", "england", "scotland", "wales", "northern ireland"],
  US: ["usa", "u.s.a.", "u.s.", "us", "america"],
  AE: ["uae"],
  NL: ["holland"],
};

const LIMIT = 80;

/**
 * What the public stall shows: the saved location text, plus the country when the text does not
 * already name it. No country, or no location text, leaves the text exactly as saved.
 */
export function stallLocationLabel(location: string | null | undefined, countryCode: string | null | undefined): string {
  const text = (location ?? "").trim();
  const code = parseStallCountry(countryCode);
  if (!text || !code) return text;
  const name = stallCountryName(code);
  const lower = text.toLowerCase();
  const names = [name.toLowerCase(), ...(ALIASES[code] ?? [])];
  const words = lower.split(/[^a-z0-9.]+/).filter(Boolean);
  const named = names.some((n) => (n.includes(" ") || n.includes(".") ? lower.includes(n) : words.includes(n)));
  if (named) return text;
  return `${text}, ${name}`.slice(0, LIMIT * 2);
}
