/**
 * PixeoCommerce Stalls — Domestic Shipping Carriers, Price Caps & Seller Shipping Config
 *
 * Source data: lib/stalls/shippingCarriers.json (from Shared/PixeoCommerce/STALLS_SHIPPING_CARRIERS.json).
 * - Launch countries: UK (GB), US (US), and all 27 EU member states.
 * - CA and AU are flagged off at launch (STALL_ENABLE_CA_AU=true to turn on).
 * - Domestic shipping only at launch (buyer country must match seller country).
 * - Soft cap = service priceMax (or admin override); Hard cap = 2x priceMax (or admin override).
 * - Payout release: 2 days after tracked delivery; 7 days after dispatch for untracked services
 *   (proposed default for founder confirmation).
 */

import rawCarriers from "./shippingCarriers.json" with { type: "json" };
import {
  type StallCurrency,
  currencyForCountry,
  formatStallMoney,
  isLaunchCountryEnabled,
} from "./currencies";

export const TRACKED_AUTO_RELEASE_DAYS = 2;
/** Proposed default for untracked domestic services (for founder confirmation). */
export const UNTRACKED_AUTO_RELEASE_DAYS = 7;

export type ShippingSpeed = "Standard" | "Express";

export interface CarrierServiceSpec {
  name: string;
  speed: ShippingSpeed;
  tracked: boolean;
  signature: boolean;
  days: string;
  priceMin: number;
  priceMax: number;
  source: string;
  notes?: string;
}

export interface CarrierSpec {
  name: string;
  source: string;
  services: CarrierServiceSpec[];
}

export interface CountryCarrierSpec {
  countryCode: string;
  countryName: string;
  currency: string;
  region: string;
  carriers: CarrierSpec[];
}

export interface ShippingCapOverride {
  countryCode: string;
  carrierName: string;
  serviceName: string;
  softCapMinor: number;
  hardCapMinor: number;
}

export interface SellerShippingService {
  id: string;
  carrierName: string;
  serviceName: string;
  speed: ShippingSpeed;
  tracked: boolean;
  priceMinor: number;
  days?: string;
  isOther?: boolean;
}

export interface StallShippingConfig {
  countryCode: string;
  currency: StallCurrency;
  freeOverMinor: number | null;
  services: SellerShippingService[];
}

const ALL_COUNTRIES = rawCarriers as CountryCarrierSpec[];

export function getAllCarrierCountries(): CountryCarrierSpec[] {
  return ALL_COUNTRIES;
}

export function getLaunchCountries(): Array<{
  countryCode: string;
  countryName: string;
  currency: StallCurrency;
  region: string;
}> {
  return ALL_COUNTRIES.filter((c) => isLaunchCountryEnabled(c.countryCode)).map((c) => ({
    countryCode: c.countryCode,
    countryName: c.countryName,
    currency: currencyForCountry(c.countryCode),
    region: c.region,
  }));
}

export function getCountryCarriers(countryCode: string): CountryCarrierSpec | null {
  const code = (countryCode || "").trim().toUpperCase();
  if (!isLaunchCountryEnabled(code)) return null;
  return ALL_COUNTRIES.find((c) => c.countryCode === code) ?? null;
}

export function isDomesticShippingAllowed(
  sellerCountry: string | null | undefined,
  buyerCountry: string | null | undefined
): boolean {
  const s = (sellerCountry || "GB").trim().toUpperCase();
  const b = (buyerCountry || "").trim().toUpperCase();
  if (!b) return false;
  return s === b && isLaunchCountryEnabled(s);
}

/**
 * Resolve soft cap and hard cap (in minor units) for a carrier service or "Other courier".
 * Admin overrides take priority over the JSON priceMax / 2x priceMax defaults.
 */
export function resolveShippingCaps(
  countryCode: string,
  carrierName: string,
  serviceName: string,
  speed: ShippingSpeed,
  overrides: ShippingCapOverride[] = []
): { softCapMinor: number; hardCapMinor: number; priceMinMinor: number } {
  const code = countryCode.trim().toUpperCase();
  const override = overrides.find(
    (o) =>
      o.countryCode.toUpperCase() === code &&
      o.carrierName.toLowerCase() === carrierName.trim().toLowerCase() &&
      o.serviceName.toLowerCase() === serviceName.trim().toLowerCase()
  );

  const country = ALL_COUNTRIES.find((c) => c.countryCode === code);
  const carrier = country?.carriers.find(
    (c) => c.name.toLowerCase() === carrierName.trim().toLowerCase()
  );
  const service = carrier?.services.find(
    (s) => s.name.toLowerCase() === serviceName.trim().toLowerCase()
  );

  if (override) {
    return {
      softCapMinor: override.softCapMinor,
      hardCapMinor: override.hardCapMinor,
      priceMinMinor: service ? Math.round(service.priceMin * 100) : 0,
    };
  }

  if (service) {
    const softCapMinor = Math.round(service.priceMax * 100);
    return {
      softCapMinor,
      hardCapMinor: softCapMinor * 2,
      priceMinMinor: Math.round(service.priceMin * 100),
    };
  }

  // "Other courier" fallback: use the country's highest priceMax for the chosen speed (or £15 / £30 default).
  const speedMatches =
    country?.carriers.flatMap((c) => c.services).filter((s) => s.speed === speed) ?? [];
  const maxForSpeed = speedMatches.reduce((m, s) => Math.max(m, s.priceMax), speed === "Express" ? 20 : 12);
  const softCapMinor = Math.round(maxForSpeed * 100);
  return {
    softCapMinor,
    hardCapMinor: softCapMinor * 2,
    priceMinMinor: 0,
  };
}

export interface ShippingValidationResult {
  ok: boolean;
  warning?: string;
  error?: string;
  softCapMinor: number;
  hardCapMinor: number;
}

export function validateSellerShippingOption(
  countryCode: string,
  option: Pick<SellerShippingService, "carrierName" | "serviceName" | "speed" | "priceMinor">,
  overrides: ShippingCapOverride[] = []
): ShippingValidationResult {
  const currency = currencyForCountry(countryCode);
  const caps = resolveShippingCaps(
    countryCode,
    option.carrierName,
    option.serviceName,
    option.speed,
    overrides
  );

  if (!option.carrierName.trim() || !option.serviceName.trim()) {
    return { ok: false, error: "Enter both a courier name and a service name.", ...caps };
  }
  if (!Number.isFinite(option.priceMinor) || option.priceMinor < 0) {
    return { ok: false, error: "Enter a postage price of 0 or more.", ...caps };
  }
  if (option.priceMinor > caps.hardCapMinor) {
    return {
      ok: false,
      error: `${option.carrierName} ${option.serviceName} cannot exceed ${formatStallMoney(caps.hardCapMinor, currency)} (maximum cap).`,
      ...caps,
    };
  }
  if (option.priceMinor > caps.softCapMinor) {
    return {
      ok: true,
      warning: `Higher than usual (typical up to ${formatStallMoney(caps.softCapMinor, currency)}). Buyers may compare postage.`,
      ...caps,
    };
  }
  return { ok: true, ...caps };
}

/**
 * Parse and validate a seller's full shipping config before saving to stores.stall_shipping_config.
 */
export function parseStallShippingConfig(
  raw: unknown,
  overrides: ShippingCapOverride[] = []
): { ok: true; config: StallShippingConfig; warnings: string[] } | { ok: false; error: string } {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const countryCode = typeof body.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "GB";
  if (!isLaunchCountryEnabled(countryCode)) {
    return {
      ok: false,
      error: "Stalls are currently open to sellers in the UK, the US, and EU countries.",
    };
  }

  const currency = currencyForCountry(countryCode);
  const rawFreeOver = body.freeOverMinor;
  let freeOverMinor: number | null = null;
  if (rawFreeOver !== null && rawFreeOver !== undefined && rawFreeOver !== "") {
    const n = Math.round(Number(rawFreeOver));
    if (!Number.isFinite(n) || n < 0 || n > 500_000) {
      return { ok: false, error: "Check your free-postage threshold." };
    }
    freeOverMinor = n === 0 ? null : n;
  }

  const rawServices = Array.isArray(body.services) ? body.services : [];
  if (rawServices.length > 25) {
    return { ok: false, error: "You can offer up to 25 shipping services." };
  }

  const services: SellerShippingService[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();

  for (const item of rawServices) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const carrierName = typeof row.carrierName === "string" ? row.carrierName.trim().slice(0, 80) : "";
    const serviceName = typeof row.serviceName === "string" ? row.serviceName.trim().slice(0, 100) : "";
    const speed: ShippingSpeed = row.speed === "Express" ? "Express" : "Standard";
    const tracked = row.tracked !== false;
    const priceMinor = Math.round(Number(row.priceMinor ?? 0));
    const days = typeof row.days === "string" ? row.days.trim().slice(0, 60) : undefined;
    const isOther = row.isOther === true;
    const id =
      typeof row.id === "string" && row.id.trim()
        ? row.id.trim().slice(0, 120)
        : `${carrierName.toLowerCase()}::${serviceName.toLowerCase()}`.replace(/[^a-z0-9:_-]+/g, "-");

    if (seen.has(id)) continue;
    seen.add(id);

    const check = validateSellerShippingOption(
      countryCode,
      { carrierName, serviceName, speed, priceMinor },
      overrides
    );
    if (!check.ok) return { ok: false, error: check.error || "Invalid shipping service." };
    if (check.warning) warnings.push(`${carrierName} ${serviceName}: ${check.warning}`);

    services.push({ id, carrierName, serviceName, speed, tracked, priceMinor, days, isOther });
  }

  return {
    ok: true,
    config: { countryCode, currency, freeOverMinor, services },
    warnings,
  };
}

/**
 * Effective postage in minor units for a buyer cart choosing a service, applying freeOverMinor.
 */
export function computeCartPostageMinor(
  service: SellerShippingService,
  itemSubtotalMinor: number,
  freeOverMinor: number | null
): number {
  if (
    freeOverMinor !== null &&
    freeOverMinor > 0 &&
    itemSubtotalMinor >= freeOverMinor &&
    service.speed === "Standard"
  ) {
    return 0;
  }
  return Math.max(0, Math.round(service.priceMinor));
}

/**
 * Cheapest postage in major units (e.g. pounds) for an item card, "more items" row, or pinned item.
 * When the stall has saved postage services, returns the cheapest effective cost using
 * computeCartPostageMinor (so the free-over rule applies to Standard services).
 * Falls back to the item's own postage_price only when no services are saved.
 * Digital items always return 0.
 */
export function stallCardPostageMajor(
  item: { pricePounds: number; postagePounds: number; digital?: boolean },
  postage?: { services?: SellerShippingService[]; freeOverMinor?: number | null } | null
): number {
  if (item.digital) return 0;
  const services = postage?.services ?? [];
  if (services.length === 0) return Math.max(0, Number(item.postagePounds) || 0);
  const itemMinor = Math.max(0, Math.round((Number(item.pricePounds) || 0) * 100));
  const freeOverMinor = postage?.freeOverMinor ?? null;
  let minMinor = Infinity;
  for (const svc of services) {
    const cost = computeCartPostageMinor(svc, itemMinor, freeOverMinor);
    if (cost < minMinor) minMinor = cost;
  }
  return Number.isFinite(minMinor) ? minMinor / 100 : Math.max(0, Number(item.postagePounds) || 0);
}

export function readStallShippingConfig(
  raw: unknown,
  fallbackCountry = "GB"
): StallShippingConfig {
  const code = isLaunchCountryEnabled(fallbackCountry) ? fallbackCountry.toUpperCase() : "GB";
  const currency = currencyForCountry(code);
  if (!raw || typeof raw !== "object") {
    return { countryCode: code, currency, freeOverMinor: null, services: [] };
  }
  const obj = raw as Record<string, unknown>;
  const countryCode =
    typeof obj.countryCode === "string" && isLaunchCountryEnabled(obj.countryCode)
      ? obj.countryCode.toUpperCase()
      : code;
  const services = Array.isArray(obj.services) ? (obj.services as SellerShippingService[]) : [];
  const freeOverMinor =
    typeof obj.freeOverMinor === "number" && Number.isFinite(obj.freeOverMinor) && obj.freeOverMinor > 0
      ? Math.round(obj.freeOverMinor)
      : null;
  return {
    countryCode,
    currency: currencyForCountry(countryCode),
    freeOverMinor,
    services,
  };
}
