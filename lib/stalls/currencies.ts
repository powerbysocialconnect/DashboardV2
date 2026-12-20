/**
 * PixeoCommerce Stalls — Launch Countries & Multi-Currency Helpers
 *
 * Launch regions (founder, 19 Dec 2026):
 * - UK (GB)  -> GBP (£)
 * - US (US)  -> USD ($)
 * - EU (27)  -> EUR (€)
 * - CA / AU  -> flagged off at launch (STALL_ENABLE_CA_AU=true to enable)
 */

export type StallCurrency = "GBP" | "USD" | "EUR";

export const EU_COUNTRY_CODES = new Set<string>([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

export const FLAGGED_OFF_COUNTRY_CODES = new Set<string>(["CA", "AU"]);

export function isEuCountry(countryCode: string | null | undefined): boolean {
  return EU_COUNTRY_CODES.has((countryCode || "").trim().toUpperCase());
}

export function isCaAuEnabled(): boolean {
  return process.env.STALL_ENABLE_CA_AU === "true";
}

export function isLaunchCountryEnabled(countryCode: string | null | undefined): boolean {
  const code = (countryCode || "").trim().toUpperCase();
  if (code === "GB" || code === "US" || EU_COUNTRY_CODES.has(code)) return true;
  if (FLAGGED_OFF_COUNTRY_CODES.has(code)) return isCaAuEnabled();
  return false;
}

/**
 * Every country a stall can sell from today: the UK, the US and the EU, plus CA/AU when that flag is on.
 * The one source for the stall country picker, server checks and city suggestions, so a newly launched
 * country shows up everywhere without another list.
 */
export function sellableStallCountryCodes(): string[] {
  const codes = ["GB", "US", ...EU_COUNTRY_CODES, ...FLAGGED_OFF_COUNTRY_CODES];
  return codes.filter((code) => isLaunchCountryEnabled(code));
}

export function normalizeStallCurrency(raw: string | null | undefined): StallCurrency {
  const c = (raw || "").trim().toUpperCase();
  if (c === "USD") return "USD";
  if (c === "EUR") return "EUR";
  return "GBP";
}

export function currencyForCountry(countryCode: string | null | undefined): StallCurrency {
  const code = (countryCode || "").trim().toUpperCase();
  if (code === "US") return "USD";
  if (EU_COUNTRY_CODES.has(code)) return "EUR";
  return "GBP";
}

/**
 * A stall's money currency, from the seller country it ships from (stall_shipping_config.countryCode, else
 * stores.country, else GB). Same rule as checkout, so the dashboard shows the currency buyers pay in.
 */
export function stallCurrencyOf(store: {
  country?: string | null;
  stall_shipping_config?: unknown;
}): { currency: StallCurrency; country: string } {
  const config = store.stall_shipping_config;
  const fromConfig =
    config && typeof config === "object" && typeof (config as { countryCode?: unknown }).countryCode === "string"
      ? ((config as { countryCode: string }).countryCode || "").trim().toUpperCase()
      : "";
  const country = (fromConfig || store.country || "GB").trim().toUpperCase();
  return { currency: currencyForCountry(country), country };
}

export function currencySymbol(currency: StallCurrency = "GBP"): string {
  switch (currency) {
    case "USD":
      return "$";
    case "EUR":
      return "€";
    default:
      return "£";
  }
}

export function formatStallMoney(minorUnits: number, currency: StallCurrency = "GBP"): string {
  const safe = Number.isFinite(minorUnits) ? Math.max(0, Math.round(minorUnits)) : 0;
  return `${currencySymbol(currency)}${(safe / 100).toFixed(2)}`;
}

export function formatCompactStallMoney(minorUnits: number, currency: StallCurrency = "GBP"): string {
  const safe = Number.isFinite(minorUnits) ? Math.max(0, Math.round(minorUnits)) : 0;
  const sym = currencySymbol(currency);
  if (safe % 100 === 0) return `${sym}${safe / 100}`;
  return `${sym}${(safe / 100).toFixed(2)}`;
}

export function buyerProtectionFormulaLabel(currency: StallCurrency = "GBP"): string {
  switch (currency) {
    case "USD":
      return "5% + $0.50 per order";
    case "EUR":
      return "5% + €0.50 per order";
    default:
      return "5% + 50p per order";
  }
}

export const US_STATES: ReadonlyArray<{ code: string; name: string }> = [
  { code: "AL", name: "Alabama" }, { code: "AK", name: "Alaska" }, { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" }, { code: "CA", name: "California" }, { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" }, { code: "DE", name: "Delaware" }, { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" }, { code: "GA", name: "Georgia" }, { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" }, { code: "IL", name: "Illinois" }, { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" }, { code: "KS", name: "Kansas" }, { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" }, { code: "ME", name: "Maine" }, { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" }, { code: "MI", name: "Michigan" }, { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" }, { code: "MO", name: "Missouri" }, { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" }, { code: "NV", name: "Nevada" }, { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" }, { code: "NM", name: "New Mexico" }, { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" }, { code: "ND", name: "North Dakota" }, { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" }, { code: "OR", name: "Oregon" }, { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" }, { code: "SC", name: "South Carolina" }, { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" }, { code: "TX", name: "Texas" }, { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" }, { code: "VA", name: "Virginia" }, { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" }, { code: "WI", name: "Wisconsin" }, { code: "WY", name: "Wyoming" },
];
