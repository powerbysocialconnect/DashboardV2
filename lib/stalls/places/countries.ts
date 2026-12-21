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

/** IANA time zone to ISO country code for stall default guessing (filtered through parseStallCountry). */
const TIMEZONE_COUNTRY: Readonly<Record<string, string>> = {
  // UK
  "Europe/London": "GB",
  "Europe/Belfast": "GB",
  "Europe/Guernsey": "GB",
  "Europe/Jersey": "GB",
  "Europe/Isle_of_Man": "GB",
  GB: "GB",
  "GB-Eire": "GB",
  // Ireland
  "Europe/Dublin": "IE",
  Eire: "IE",
  // EU
  "Europe/Vienna": "AT",
  "Europe/Brussels": "BE",
  "Europe/Sofia": "BG",
  "Europe/Zagreb": "HR",
  "Asia/Nicosia": "CY",
  "Asia/Famagusta": "CY",
  "Europe/Nicosia": "CY",
  "Europe/Prague": "CZ",
  "Europe/Copenhagen": "DK",
  "Europe/Tallinn": "EE",
  "Europe/Helsinki": "FI",
  "Europe/Mariehamn": "FI",
  "Europe/Paris": "FR",
  "Europe/Berlin": "DE",
  "Europe/Busingen": "DE",
  "Europe/Athens": "GR",
  "Europe/Budapest": "HU",
  "Europe/Rome": "IT",
  "Europe/Riga": "LV",
  "Europe/Vilnius": "LT",
  "Europe/Luxembourg": "LU",
  "Europe/Malta": "MT",
  "Europe/Amsterdam": "NL",
  "Europe/Warsaw": "PL",
  "Europe/Lisbon": "PT",
  "Atlantic/Madeira": "PT",
  "Atlantic/Azores": "PT",
  "Europe/Bucharest": "RO",
  "Europe/Bratislava": "SK",
  "Europe/Ljubljana": "SI",
  "Europe/Madrid": "ES",
  "Africa/Ceuta": "ES",
  "Atlantic/Canary": "ES",
  "Europe/Stockholm": "SE",
  // US
  "America/New_York": "US",
  "America/Detroit": "US",
  "America/Kentucky/Louisville": "US",
  "America/Kentucky/Monticello": "US",
  "America/Indiana/Indianapolis": "US",
  "America/Indiana/Vincennes": "US",
  "America/Indiana/Winamac": "US",
  "America/Indiana/Marengo": "US",
  "America/Indiana/Petersburg": "US",
  "America/Indiana/Vevay": "US",
  "America/Chicago": "US",
  "America/Indiana/Tell_City": "US",
  "America/Indiana/Knox": "US",
  "America/Menominee": "US",
  "America/North_Dakota/Center": "US",
  "America/North_Dakota/New_Salem": "US",
  "America/North_Dakota/Beulah": "US",
  "America/Denver": "US",
  "America/Boise": "US",
  "America/Phoenix": "US",
  "America/Los_Angeles": "US",
  "America/Anchorage": "US",
  "America/Juneau": "US",
  "America/Sitka": "US",
  "America/Metlakatla": "US",
  "America/Yakutat": "US",
  "America/Nome": "US",
  "America/Adak": "US",
  "Pacific/Honolulu": "US",
  "US/Eastern": "US",
  "US/Central": "US",
  "US/Mountain": "US",
  "US/Pacific": "US",
  "US/Alaska": "US",
  "US/Hawaii": "US",
  // CA / AU (only returned when STALL_ENABLE_CA_AU=true)
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Australia/Brisbane": "AU",
  "Australia/Perth": "AU",
  "Australia/Adelaide": "AU",
};

/** First guess for the picker: the device time zone when sellable, then the browser's region, else United Kingdom. */
export function defaultStallCountry(
  locales: readonly string[] | undefined | null,
  timeZone?: string | null
): string {
  if (typeof timeZone === "string" && timeZone.trim()) {
    const tzCode = parseStallCountry(TIMEZONE_COUNTRY[timeZone.trim()]);
    if (tzCode) return tzCode;
  }
  for (const locale of locales ?? []) {
    const region = locale.split(/[-_]/)[1]?.toUpperCase();
    const code = parseStallCountry(region);
    if (code) return code;
  }
  return "GB";
}
