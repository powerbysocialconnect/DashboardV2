/**
 * PixeoCommerce Stalls — Domestic Shipping Carriers, Price Caps & Seller Shipping Config
 *
 * Source data: lib/stalls/shippingCarriers.json (from Shared/PixeoCommerce/STALLS_SHIPPING_CARRIERS.json).
 * - Launch countries: UK (GB), US (US), and all 27 EU member states.
 * - CA and AU are flagged off at launch (STALL_ENABLE_CA_AU=true to turn on).
 * - Domestic shipping only at launch (buyer country must match seller country).
 * - Soft cap = service priceMax (or admin override); Hard cap = 2x priceMax (or admin override).
 * - Payout release: 7 days after expected delivery for tracked and untracked services;
 *   7 days after payment for digital-only orders.
 */

import rawCarriers from "./shippingCarriers.json" with { type: "json" };
import {
  type StallCurrency,
  currencyForCountry,
  formatStallMoney,
  isLaunchCountryEnabled,
} from "./currencies";

export const TRACKED_AUTO_RELEASE_DAYS = 7;
export const UNTRACKED_AUTO_RELEASE_DAYS = 7;
export const DIGITAL_HOLD_DAYS = 7;
/** Hold length used on pre-change tracked orders whose orders.payout_hold_days is NULL. */
export const LEGACY_TRACKED_AUTO_RELEASE_DAYS = 2;
/** Completed stall sales required before buyer "All good" triggers early payout under the automatic rule. */
export const STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES = 10;

export type StallEarlyPayoutPolicy = "automatic" | "always" | "never";

/**
 * Normalizes stores.early_payout_policy. NULL/undefined means "automatic".
 * Any unexpected non-null value fails closed to "never".
 */
export function normalizeEarlyPayoutPolicy(raw: unknown): StallEarlyPayoutPolicy {
  if (raw === null || raw === undefined || raw === "automatic") return "automatic";
  if (raw === "always") return "always";
  return "never";
}

/**
 * Pure server/UI check for whether a buyer tapping "All good" releases payout immediately.
 * Fails closed (returns false) on any read error or invalid count/policy.
 */
export function canReleaseEarlyOnBuyerConfirm(input: {
  policy: unknown;
  completedSales: number | null | undefined;
  readError?: boolean;
}): boolean {
  if (input.readError) return false;
  const policy = normalizeEarlyPayoutPolicy(input.policy);
  if (policy === "always") return true;
  if (policy === "never") return false;
  return (
    typeof input.completedSales === "number" &&
    Number.isFinite(input.completedSales) &&
    input.completedSales >= STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES
  );
}

export function formatCompletedSalesProgress(completedSales: number): string {
  const capped = Math.min(
    Math.max(0, Math.floor(completedSales || 0)),
    STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES
  );
  return `${capped} of ${STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed sales`;
}

export function sellerEarlyPayoutRuleCopy(input: {
  policy: StallEarlyPayoutPolicy;
  completedSales: number;
}): string {
  const count = Math.max(0, Math.floor(input.completedSales || 0));
  if (input.policy === "always") {
    return `Tracked and untracked orders are paid out as soon as the buyer taps All good, or ${TRACKED_AUTO_RELEASE_DAYS} days after the expected delivery date. Digital items: ${DIGITAL_HOLD_DAYS} days after payment.`;
  }
  if (input.policy === "never") {
    return `Payouts are released ${TRACKED_AUTO_RELEASE_DAYS} days after the expected delivery date for tracked and untracked orders, or ${DIGITAL_HOLD_DAYS} days after payment for digital items.`;
  }
  if (count >= STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES) {
    return `You have ${formatCompletedSalesProgress(count)}. Tracked and untracked orders are paid out as soon as the buyer taps All good, or ${TRACKED_AUTO_RELEASE_DAYS} days after the expected delivery date. Digital items: ${DIGITAL_HOLD_DAYS} days after payment.`;
  }
  return `New stalls are paid ${TRACKED_AUTO_RELEASE_DAYS} days after the expected delivery date (digital items: ${DIGITAL_HOLD_DAYS} days after payment). After ${STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed sales, you're paid as soon as the buyer taps All good. Progress: ${formatCompletedSalesProgress(count)}.`;
}

export function sellerShipHintCopy(input: {
  tracked: boolean;
  noHold: boolean;
  policy: StallEarlyPayoutPolicy;
  completedSales: number;
}): string {
  if (input.noHold) {
    return input.tracked
      ? "A tracking code is needed for tracked services."
      : "This is an untracked service. Add a code only if you have one.";
  }
  const lead = input.tracked
    ? "A tracking code is needed for tracked services."
    : "This is an untracked service.";
  const holdDays = input.tracked ? TRACKED_AUTO_RELEASE_DAYS : UNTRACKED_AUTO_RELEASE_DAYS;
  const count = Math.max(0, Math.floor(input.completedSales || 0));
  if (input.policy === "always") {
    return `${lead} Your payout is released as soon as the buyer taps All good, or ${holdDays} days after the expected delivery date.`;
  }
  if (input.policy === "never") {
    return `${lead} Your payout is released ${holdDays} days after the expected delivery date.`;
  }
  if (count >= STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES) {
    return `${lead} Your payout is released as soon as the buyer taps All good, or ${holdDays} days after the expected delivery date (${formatCompletedSalesProgress(count)}).`;
  }
  return `${lead} New stalls are paid ${holdDays} days after the expected delivery date. After ${STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed sales, you're paid as soon as the buyer taps All good (${count} of ${STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES} completed).`;
}

export function adminEarlyPayoutActiveLabel(input: {
  policy: StallEarlyPayoutPolicy;
  completedSales: number;
}): string {
  const count = Math.max(0, Math.floor(input.completedSales || 0));
  if (input.policy === "always") return "Always allow (admin override)";
  if (input.policy === "never") return "Never allow (admin override)";
  return count >= STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES
    ? `Automatic: early payout active (${formatCompletedSalesProgress(count)})`
    : `Automatic: waits ${TRACKED_AUTO_RELEASE_DAYS} days (${formatCompletedSalesProgress(count)})`;
}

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

export interface StallPostageLine {
  digital?: boolean;
  /** "Free postage on this item". Callers only pass true while the stall's plan includes it. */
  freePostage?: boolean;
  /** The item's own postage price. Only used by a stall with no saved services. */
  postageMinor: number;
  /** This line's item price times quantity, before any discount. Lets the spend rule count physical items only. */
  priceMinor?: number;
}

/** What decides the postage of a stall: its saved services and the spend that makes Standard free. */
export interface StallPostageRules {
  services?: SellerShippingService[];
  /** Null when the owner set none, or their plan does not include it. */
  freeOverMinor?: number | null;
}

const isPhysical = (line: StallPostageLine) => line.digital !== true;

/**
 * The part of the spend that counts towards free postage: physical items only, never digital ones. A discount
 * comes off in proportion to the physical items' share, rounded down, so the buyer never gets it for less.
 * Lines without a priceMinor (a single item's card) count the whole subtotal.
 */
export function stallPhysicalSpendMinor(lines: StallPostageLine[], subtotalMinor: number): number {
  const subtotal = Math.max(0, Math.round(Number(subtotalMinor) || 0));
  if (!lines.every((line) => typeof line.priceMinor === "number" && Number.isFinite(line.priceMinor))) return subtotal;
  const priceOf = (line: StallPostageLine) => Math.max(0, Math.round(line.priceMinor as number));
  const all = lines.reduce((sum, line) => sum + priceOf(line), 0);
  const physical = lines.reduce((sum, line) => sum + (isPhysical(line) ? priceOf(line) : 0), 0);
  if (all <= 0 || physical >= all) return subtotal;
  return Math.floor((subtotal * physical) / all);
}

/** Standard postage is free: every item that needs posting is free, or the physical spend is reached. */
function isStandardFree(lines: StallPostageLine[], subtotalMinor: number, freeOverMinor: number | null | undefined): boolean {
  return (
    lines.filter(isPhysical).every((line) => line.freePostage === true) ||
    (typeof freeOverMinor === "number" && freeOverMinor > 0 && stallPhysicalSpendMinor(lines, subtotalMinor) >= freeOverMinor)
  );
}

/**
 * The postage of one order, in minor units. Cards, item pages, bags, offers and checkout all use this, so the
 * price a buyer sees is the price they pay. Free postage is for Standard only; Express keeps its price.
 */
export function stallPostageMinor(order: {
  lines: StallPostageLine[];
  /** The buyer's choice, or null when the seller has saved no services. */
  service: SellerShippingService | null;
  /** Item prices after any discount code, before postage and Buyer Protection. Digital lines are left out of the spend rule. */
  subtotalMinor: number;
  freeOverMinor: number | null | undefined;
}): number {
  const { lines, service, subtotalMinor, freeOverMinor } = order;
  if (!lines.some(isPhysical)) return 0;
  const standardFree = isStandardFree(lines, subtotalMinor, freeOverMinor);
  if (service) return service.speed === "Standard" && standardFree ? 0 : Math.max(0, Math.round(service.priceMinor));
  if (standardFree) return 0;
  return lines.reduce(
    (most, line) => (isPhysical(line) && !line.freePostage ? Math.max(most, Math.round(line.postageMinor) || 0) : most),
    0
  );
}

export type StallFreePostageState =
  | { kind: "none" }
  /** Spend this much more and Standard postage is free. */
  | { kind: "more"; missingMinor: number }
  | { kind: "got" };

/** Where a bag stands with the seller's free postage offers. "none" while no offer applies. */
export function stallFreePostageState(order: {
  lines: StallPostageLine[];
  services: SellerShippingService[];
  subtotalMinor: number;
  freeOverMinor: number | null | undefined;
}): StallFreePostageState {
  const { lines, services, subtotalMinor, freeOverMinor } = order;
  if (!lines.some(isPhysical)) return { kind: "none" };
  // Free postage is Standard postage, so a stall that only sends Express has none to give.
  if (services.length > 0 && !services.some((s) => s.speed === "Standard")) return { kind: "none" };
  if (isStandardFree(lines, subtotalMinor, freeOverMinor)) return { kind: "got" };
  // Nothing to spend towards when Standard postage costs nothing already.
  const standard = services.filter((s) => s.speed === "Standard");
  const cheapest = Math.min(
    ...(standard.length > 0 ? standard : [null]).map((service) => stallPostageMinor({ lines, service, subtotalMinor, freeOverMinor }))
  );
  return freeOverMinor && cheapest > 0
    ? { kind: "more", missingMinor: freeOverMinor - stallPhysicalSpendMinor(lines, subtotalMinor) }
    : { kind: "none" };
}

/**
 * The service an order goes with: the buyer's own pick, else Standard while it is free, else the seller's first one.
 * Null when nothing needs posting or the seller has saved no services.
 */
export function chooseStallService(
  order: Parameters<typeof stallFreePostageState>[0],
  selectedId: unknown
): SellerShippingService | null {
  const { lines, services } = order;
  if (!lines.some(isPhysical)) return null;
  const picked = services.find((s) => s.id === selectedId);
  if (picked) return picked;
  const free = stallFreePostageState(order).kind === "got" ? services.find((s) => s.speed === "Standard") : null;
  return free ?? services[0] ?? null;
}

/** A bag line as the carts keep it. */
export interface StallBagLine {
  pricePounds: number;
  postagePounds: number;
  quantity: number;
  digital?: boolean;
  freePostage?: boolean;
}

/** Everything a bag shows about postage, worked out the way checkout does. */
export function stallBagPostage(
  items: StallBagLine[],
  postage: (StallPostageRules & { selectedId?: string }) | null | undefined,
  discountMinor: number,
  currency: StallCurrency
) {
  const services = postage?.services ?? [];
  const freeOverMinor = postage?.freeOverMinor ?? null;
  const lines = items.map((i) => ({
    digital: i.digital,
    freePostage: i.freePostage,
    postageMinor: Math.round((Number(i.postagePounds) || 0) * 100),
    priceMinor: Math.round((Number(i.pricePounds) || 0) * 100) * Math.max(1, i.quantity),
  }));
  const itemsMinor = items.reduce((sum, i) => sum + Math.round(i.pricePounds * 100) * Math.max(1, i.quantity), 0);
  const subtotalMinor = Math.max(0, itemsMinor - Math.max(0, discountMinor));
  const priceOf = (chosen: SellerShippingService | null) =>
    stallPostageMinor({ lines, service: chosen, subtotalMinor, freeOverMinor });
  const state = stallFreePostageState({ lines, services, subtotalMinor, freeOverMinor });
  const service = chooseStallService({ lines, services, subtotalMinor, freeOverMinor }, postage?.selectedId);
  const note =
    state.kind === "more"
      ? `Spend ${formatStallMoney(state.missingMinor, currency)} more for free postage`
      : state.kind === "none"
        ? ""
        : service && service.speed !== "Standard"
          ? "Choose Standard for free postage"
          : "You've got free postage";
  return { service, postageMinor: priceOf(service), priceOf, state, note };
}

/**
 * Cheapest postage in major units (e.g. pounds) for one item: its card, its row under another item, an offer.
 * With saved services it is the cheapest of them; without, the item's own postage price. Free rules included.
 */
export function stallCardPostageMajor(
  item: { pricePounds: number; postagePounds: number; digital?: boolean; freePostage?: boolean },
  postage?: StallPostageRules | null
): number {
  const services = postage?.services ?? [];
  const priceOf = (service: SellerShippingService | null) =>
    stallPostageMinor({
      lines: [
        {
          digital: item.digital,
          freePostage: item.freePostage,
          postageMinor: Math.round((Number(item.postagePounds) || 0) * 100),
        },
      ],
      service,
      subtotalMinor: Math.max(0, Math.round((Number(item.pricePounds) || 0) * 100)),
      freeOverMinor: postage?.freeOverMinor,
    });
  return (services.length > 0 ? Math.min(...services.map(priceOf)) : priceOf(null)) / 100;
}

/** Free postage is on for this one item: the seller marked it free, or its price reaches the spend. */
export function stallItemFreePostage(
  item: { pricePounds: number; postagePounds: number; digital?: boolean; freePostage?: boolean },
  postage: StallPostageRules | null | undefined
): boolean {
  return stallBagPostage([{ ...item, quantity: 1 }], postage, 0, "GBP").state.kind === "got";
}

/** Cheapest postage in major units when this item sells for an offered amount. */
export const stallOfferPostageMajor = (
  item: { postagePounds: number; digital?: boolean; freePostage?: boolean; postage?: StallPostageRules },
  amountPence: number
): number => stallCardPostageMajor({ ...item, pricePounds: amountPence / 100 }, item.postage);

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
