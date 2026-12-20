/**
 * Country choices for stall setup and settings. The codes are the Stripe-accepted list in
 * lib/shipping/countries.ts; names are full English names. Safe to import in the browser.
 */
import { STRIPE_SHIPPING_COUNTRIES } from "@/lib/shipping/countries";

const CODES = new Set<string>(STRIPE_SHIPPING_COUNTRIES);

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

/** Every selectable country, A to Z by name. */
export const STALL_COUNTRY_OPTIONS: readonly StallCountryOption[] = STRIPE_SHIPPING_COUNTRIES.map((code) => ({
  code,
  name: nameOf(code),
})).sort((a, b) => a.name.localeCompare(b.name, "en"));

/** The upper-case code when it is a selectable country, else null. Used for server-side checks. */
export function parseStallCountry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return CODES.has(code) ? code : null;
}

/** Full name for a code, or "" when the code is not selectable. */
export function stallCountryName(code: string | null | undefined): string {
  const parsed = parseStallCountry(code);
  return parsed ? nameOf(parsed) : "";
}

/** First guess for the picker: the browser's region, else United Kingdom. */
export function defaultStallCountry(locales: readonly string[] | undefined | null): string {
  for (const locale of locales ?? []) {
    const region = locale.split(/[-_]/)[1]?.toUpperCase();
    const code = parseStallCountry(region);
    if (code) return code;
  }
  return "GB";
}
