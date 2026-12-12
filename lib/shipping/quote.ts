/**
 * Shipping quote engine — pure. The quote route, the cart's free-shipping bar
 * and the checkout route all call this, so what the shopper is shown is what
 * they are charged.
 */
import { roundMoney, toMoney } from "../commerce/pricing";
import type { Destination, ShippingProfile, ShippingRate, ShippingZone } from "./types";
import { matchZone } from "./zones";
import { freeShippingApplies, normalizeFreeShipping, type FreeShippingRule } from "../discounts/freeShippingRule";
import { REST_OF_WORLD, STRIPE_SHIPPING_COUNTRIES, isShippableCountry } from "./countries";

export interface QuoteLine {
  productId: string;
  qty: number;
  unitPrice: number;
  weightKg: number;
  requiresShipping: boolean;
  profileId: string | null;
}

export interface ShippingOption {
  rateId: string;
  name: string;
  amount: number;
  estimatedDays: string | null;
  kind: string;
  pickupLocationId: string | null;
}

export type QuoteResult =
  | { ok: true; options: ShippingOption[]; freeShipping: { threshold: number; remaining: number } | null; zoneName: string }
  | { ok: false; reason: "no_zone" | "no_rate" | "nothing_to_ship" };

export interface QuoteInput {
  lines: QuoteLine[];
  /** Item subtotal after discounts, excluding shipping and tax. */
  discountedSubtotal: number;
  dest: Destination;
  profiles: ShippingProfile[];
  /** The discount's free-shipping rule (true = everywhere, no cap; false/null = none). */
  freeShippingCoupon: FreeShippingRule | boolean | null;
}

function inRange(value: number, min: unknown, max: unknown): boolean {
  const lo = toMoney(min as any);
  const hi = max === null || max === undefined || max === "" ? null : Number(max);
  if (lo !== null && value < lo) return false;
  if (hi !== null && Number.isFinite(hi) && value >= hi) return false;
  return true;
}

interface Group {
  profile: ShippingProfile;
  weightKg: number;
  subtotal: number;
  /** This group's share of the order discount applied; price tiers use it, like free_over. */
  discountedSubtotal: number;
}

function applicableRates(
  zone: ShippingZone,
  group: Group,
  discountedSubtotal: number,
  freeRule: FreeShippingRule | null,
  country: string
): ShippingOption[] {
  const out: ShippingOption[] = [];
  for (const r of zone.rates || []) {
    if (!r.active) continue;
    let amount = toMoney(r.amount as any) ?? 0;
    switch (r.kind) {
      case "weight":
        if (!inRange(group.weightKg, r.min_value, r.max_value)) continue;
        break;
      case "price":
        if (!inRange(group.discountedSubtotal, r.min_value, r.max_value)) continue;
        break;
      case "free_over": {
        const threshold = toMoney(r.free_over_amount as any);
        if (threshold === null || discountedSubtotal < threshold) continue;
        amount = 0;
        break;
      }
      case "pickup":
        amount = 0;
        break;
      case "flat":
      case "local_delivery":
        break;
      default:
        continue;
    }
    if (amount > 0 && freeShippingApplies(freeRule, country, { kind: r.kind, amount })) amount = 0;
    out.push({
      rateId: r.id,
      name: r.name,
      amount,
      estimatedDays: r.estimated_days ?? null,
      kind: r.kind,
      pickupLocationId: r.pickup_location_id ?? null,
    });
  }
  return out;
}

function sortOptions(options: ShippingOption[], rates: ShippingRate[]): ShippingOption[] {
  const pos = new Map(rates.map((r) => [r.id, r.position]));
  return options.sort((a, b) => a.amount - b.amount || (pos.get(a.rateId) ?? 0) - (pos.get(b.rateId) ?? 0));
}

export function quoteShipping(input: QuoteInput): QuoteResult {
  const shippable = input.lines.filter((l) => l.requiresShipping && l.qty > 0);
  if (shippable.length === 0) return { ok: false, reason: "nothing_to_ship" };

  const freeRule = normalizeFreeShipping(input.freeShippingCoupon);
  const defaultProfile = input.profiles.find((p) => p.is_default) ?? input.profiles[0];
  if (!defaultProfile) return { ok: false, reason: "no_zone" };

  // Group lines by profile (unknown/null → default).
  const groups = new Map<string, Group>();
  for (const l of shippable) {
    const profile = input.profiles.find((p) => p.id === l.profileId) ?? defaultProfile;
    const g = groups.get(profile.id) ?? { profile, weightKg: 0, subtotal: 0, discountedSubtotal: 0 };
    g.weightKg += (Number(l.weightKg) || 0) * l.qty;
    g.subtotal = roundMoney(g.subtotal + l.unitPrice * l.qty);
    groups.set(profile.id, g);
  }

  // Spread the order discount over groups in proportion to their value.
  const fullSubtotal = input.lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const ratio = fullSubtotal > 0 ? Math.min(1, Math.max(0, input.discountedSubtotal / fullSubtotal)) : 1;
  for (const g of groups.values()) g.discountedSubtotal = roundMoney(g.subtotal * ratio);

  const ordered = Array.from(groups.values()).sort(
    (a, b) => Number(b.profile.id === defaultProfile.id) - Number(a.profile.id === defaultProfile.id)
  );

  const perGroup: { zone: ShippingZone; options: ShippingOption[] }[] = [];
  for (const g of ordered) {
    const zone = matchZone(g.profile.zones || [], input.dest);
    if (!zone) return { ok: false, reason: "no_zone" };
    const options = sortOptions(applicableRates(zone, g, input.discountedSubtotal, freeRule, input.dest.country), zone.rates);
    if (options.length === 0) return { ok: false, reason: "no_rate" };
    perGroup.push({ zone, options });
  }

  const [primary, ...others] = perGroup;
  let options: ShippingOption[];
  if (others.length === 0) {
    options = primary.options;
  } else {
    // Each extra profile adds its cheapest delivery rate. Pickup only if every profile offers it.
    const extraDelivery = others.map((o) => o.options.find((x) => x.kind !== "pickup"));
    const everyPickup = others.every((o) => o.options.some((x) => x.kind === "pickup"));
    options = primary.options
      .filter((o) => (o.kind === "pickup" ? everyPickup : extraDelivery.every(Boolean)))
      .map((o) =>
        o.kind === "pickup"
          ? o
          : { ...o, amount: roundMoney(o.amount + extraDelivery.reduce((s, x) => s + (x?.amount ?? 0), 0)) }
      )
      .sort((a, b) => a.amount - b.amount);
    if (options.length === 0) return { ok: false, reason: "no_rate" };
  }

  const thresholds = (primary.zone.rates || [])
    .filter((r) => r.active && r.kind === "free_over")
    .map((r) => toMoney(r.free_over_amount as any))
    .filter((v): v is number => v !== null);
  const threshold = thresholds.length ? Math.min(...thresholds) : null;
  const freeShipping =
    threshold === null
      ? null
      : { threshold, remaining: Math.max(0, roundMoney(threshold - input.discountedSubtotal)) };

  return { ok: true, options, freeShipping, zoneName: primary.zone.name };
}

/** Countries any zone ships to (sorted) — used for Stripe's allowed countries. */
/** Countries this store ships to (for Stripe and country pickers). "Rest of world" expands to every country Stripe supports. */
export function shippingCountries(profiles: ShippingProfile[]): string[] {
  const set = new Set<string>();
  for (const p of profiles)
    for (const z of p.zones || [])
      for (const c of z.countries || []) {
        const code = c.toUpperCase();
        if (code === REST_OF_WORLD) return [...STRIPE_SHIPPING_COUNTRIES];
        if (isShippableCountry(code)) set.add(code);
      }
  return Array.from(set).sort();
}

/**
 * Country to quote when the shopper has not chosen one yet: the store's own country when the store
 * ships there, else the first country of the default profile's first whole-country zone.
 */
export function defaultShippingCountry(profiles: ShippingProfile[], storeCountry?: string | null): string | null {
  const own = (storeCountry || "").toUpperCase();
  if (own && shippingCountries(profiles).includes(own)) return own;
  const p = profiles.find((x) => x.is_default) ?? profiles[0];
  const zones = [...(p?.zones || [])].sort((a, b) => a.position - b.position);
  const explicit = (z: ShippingZone) => (z.countries || []).map((c) => c.toUpperCase()).filter((c) => c !== REST_OF_WORLD);
  const zone =
    zones.find((z) => (z.postcode_patterns || []).length === 0 && explicit(z).length > 0) ??
    zones.find((z) => explicit(z).length > 0);
  return zone ? explicit(zone)[0] : own || null;
}

/**
 * Countries where the price depends on the postcode (some zone there is limited by postcode patterns).
 * The delivery picker asks for a postcode only for these.
 */
export function postcodeCountries(profiles: ShippingProfile[]): string[] {
  const set = new Set<string>();
  for (const p of profiles)
    for (const z of p.zones || []) {
      if ((z.postcode_patterns || []).length === 0) continue;
      for (const c of z.countries || []) {
        const code = c.toUpperCase();
        if (code === REST_OF_WORLD) continue;
        set.add(code);
      }
    }
  return Array.from(set).sort();
}
