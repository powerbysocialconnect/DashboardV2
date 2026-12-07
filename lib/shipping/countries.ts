/**
 * Country data for shipping. Nothing here assumes a home market: a store's own country comes from
 * stores.country (set in "Set up shipping"), and zones can use REST_OF_WORLD.
 */

/** Zone wildcard: any country no other zone in the same profile covers. */
export const REST_OF_WORLD = "*";

/**
 * ISO 3166-1 alpha-2 codes Stripe Checkout accepts in shipping_address_collection.allowed_countries
 * (Stripe excludes AS, CX, CC, CU, HM, IR, KP, MH, FM, NF, MP, PW, SD, SY, UM, VI).
 */
export const STRIPE_SHIPPING_COUNTRIES: readonly string[] = [
  "AC", "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ",
  "CA", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CV", "CW", "CY", "CZ",
  "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET",
  "FI", "FJ", "FK", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY",
  "HK", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IS", "IT", "JE", "JM", "JO", "JP",
  "KE", "KG", "KH", "KI", "KM", "KN", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY",
  "MA", "MC", "MD", "ME", "MF", "MG", "MK", "ML", "MM", "MN", "MO", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ",
  "NA", "NC", "NE", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM",
  "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PY", "QA", "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SZ",
  "TA", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ",
  "UA", "UG", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VN", "VU", "WF", "WS", "XK", "YE", "YT", "ZA", "ZM", "ZW",
];

const STRIPE_SET = new Set(STRIPE_SHIPPING_COUNTRIES);

export function isCountryCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{2}$/.test(value);
}

export function isShippableCountry(code: string): boolean {
  return STRIPE_SET.has(code.toUpperCase());
}

const EU_27 = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
];

/** Quick picks for the zone editor. "domestic" is filled in with the store's own country. */
export const REGION_PRESETS: { id: string; label: string; countries: string[] }[] = [
  { id: "uk_ie", label: "UK & Ireland", countries: ["GB", "IE"] },
  { id: "eu", label: "European Union", countries: EU_27 },
  { id: "europe", label: "Europe (EU + UK, CH, NO, IS)", countries: [...EU_27, "GB", "CH", "NO", "IS", "LI"] },
  { id: "north_america", label: "North America", countries: ["US", "CA", "MX"] },
  { id: "oceania", label: "Australia & New Zealand", countries: ["AU", "NZ"] },
  { id: "gulf", label: "Gulf states", countries: ["AE", "SA", "QA", "KW", "BH", "OM"] },
  { id: "rest_of_world", label: "Rest of world", countries: [REST_OF_WORLD] },
];

/** Best guess for a store's home country from its currency; null when the currency is shared (EUR…). */
const CURRENCY_COUNTRY: Record<string, string> = {
  GBP: "GB", USD: "US", CAD: "CA", AUD: "AU", NZD: "NZ", JPY: "JP", CHF: "CH", SEK: "SE", NOK: "NO",
  DKK: "DK", PLN: "PL", CZK: "CZ", HUF: "HU", RON: "RO", INR: "IN", SGD: "SG", HKD: "HK", ZAR: "ZA",
  NGN: "NG", KES: "KE", GHS: "GH", AED: "AE", SAR: "SA", MXN: "MX", BRL: "BR", TRY: "TR", ILS: "IL",
  MYR: "MY", PHP: "PH", THB: "TH", IDR: "ID", KRW: "KR", CNY: "CN", JMD: "JM", TTD: "TT", EGP: "EG",
  MAD: "MA", PKR: "PK", BDT: "BD", LKR: "LK", ISK: "IS",
};

export function guessStoreCountry(input: { country?: string | null; currency?: string | null; locale?: string | null }): string | null {
  const own = (input.country || "").toUpperCase();
  if (isCountryCode(own)) return own;
  const byCurrency = CURRENCY_COUNTRY[(input.currency || "").toUpperCase()];
  if (byCurrency) return byCurrency;
  const region = (input.locale || "").split(/[-_]/)[1]?.toUpperCase();
  return region && isCountryCode(region) && isShippableCountry(region) ? region : null;
}

/** Display name in the shopper's / merchant's language, falling back to the code. */
export function countryName(code: string, locale = "en"): string {
  if (code === REST_OF_WORLD) return "Rest of world";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}
