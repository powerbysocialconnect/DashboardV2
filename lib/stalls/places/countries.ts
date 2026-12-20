/**
 * Country choices for stall setup and settings. The sellable codes come from currencies.ts
 * (sellableStallCountryCodes); names are full English names. Safe to import in the browser.
 */
import { STRIPE_SHIPPING_COUNTRIES } from "@/lib/shipping/countries";
import { sellableStallCountryCodes } from "@/lib/stalls/currencies";

/** Every code with a known name (kept so older stalls with another country still render). */
const KNOWN = new Set<string>(STRIPE_SHIPPING_COUNTRIES);

function nameOf(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

export interface StallCountryOption {
  code: string;
  name: string;
}

/** Countries a stall can sell from: United Kingdom, United States, then the rest A to Z. */
export function stallCountryOptions(): StallCountryOption[] {
  const rank = (code: string) => (code === "GB" ? 0 : code === "US" ? 1 : 2);
  return sellableStallCountryCodes()
    .map((code) => ({ code, name: nameOf(code) }))
    .sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name, "en"));
}

/** The upper-case code when a stall can sell from it, else null. Used for server-side checks. */
export function parseStallCountry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return sellableStallCountryCodes().includes(code) ? code : null;
}

/** The upper-case code of any known country, sellable or not (older stalls). Else null. */
export function parseKnownCountry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return KNOWN.has(code) || sellableStallCountryCodes().includes(code) ? code : null;
}

/** Full name for a known code, or "" when the code is unknown. */
export function stallCountryName(code: string | null | undefined): string {
  const parsed = parseKnownCountry(code);
  return parsed ? nameOf(parsed) : "";
}

/** First guess for the picker: the browser's region when sellable, else United Kingdom. */
export function defaultStallCountry(locales: readonly string[] | undefined | null): string {
  for (const locale of locales ?? []) {
    const region = locale.split(/[-_]/)[1]?.toUpperCase();
    const code = parseStallCountry(region);
    if (code) return code;
  }
  return "GB";
}
