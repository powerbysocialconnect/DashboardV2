import type { SupabaseClient } from "@supabase/supabase-js";
import { starterShippingPlan } from "@/lib/shipping/starter";

export type RateRow = {
  id: string;
  zone_id: string;
  name: string;
  kind: "flat" | "weight" | "price" | "free_over" | "local_delivery" | "pickup";
  amount: number;
  min_value: number | null;
  max_value: number | null;
  free_over_amount: number | null;
  estimated_days: string | null;
  pickup_location_id: string | null;
  active: boolean;
  position: number;
};
export type ZoneRow = {
  id: string;
  profile_id: string;
  name: string;
  countries: string[];
  postcode_patterns: string[];
  position: number;
  shipping_rates: RateRow[];
};
export type ProfileRow = {
  id: string;
  store_id: string;
  name: string;
  is_default: boolean;
  shipping_zones: ZoneRow[];
};
export type PickupRow = {
  id: string;
  store_id: string;
  name: string;
  address: { line1?: string; city?: string; postcode?: string; country?: string };
  instructions: string | null;
  active: boolean;
};
export type ParcelRow = {
  id: string;
  store_id: string;
  name: string;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  weight_kg: number;
  is_default: boolean;
};

export interface ShippingAdminData {
  profiles: ProfileRow[];
  pickups: PickupRow[];
  parcels: ParcelRow[];
  productCounts: Record<string, number>;
}

const num = (v: any) => (v === null || v === undefined || v === "" ? null : Number(v));

export async function loadShippingAdmin(supabase: SupabaseClient, storeId: string): Promise<ShippingAdminData> {
  const [p, pk, pc] = await Promise.all([
    supabase
      .from("shipping_profiles")
      .select("*, shipping_zones(*, shipping_rates(*))")
      .eq("store_id", storeId)
      .order("created_at", { ascending: true }),
    supabase.from("pickup_locations").select("*").eq("store_id", storeId).order("created_at", { ascending: true }),
    supabase.from("parcel_presets").select("*").eq("store_id", storeId).order("created_at", { ascending: true }),
  ]);
  if (p.error) throw new Error(p.error.message);
  const profiles: ProfileRow[] = (p.data || []).map((pr: any) => ({
    ...pr,
    shipping_zones: (pr.shipping_zones || [])
      .map((z: any) => ({
        ...z,
        shipping_rates: (z.shipping_rates || [])
          .map((r: any) => ({
            ...r,
            amount: Number(r.amount),
            min_value: num(r.min_value),
            max_value: num(r.max_value),
            free_over_amount: num(r.free_over_amount),
          }))
          .sort((a: RateRow, b: RateRow) => a.position - b.position),
      }))
      .sort((a: ZoneRow, b: ZoneRow) => a.position - b.position),
  }));
  const productCounts: Record<string, number> = {};
  await Promise.all(
    profiles.map(async (pr) => {
      let q = supabase.from("products").select("id", { count: "exact", head: true }).eq("store_id", storeId);
      q = pr.is_default ? q.or(`shipping_profile_id.eq.${pr.id},shipping_profile_id.is.null`) : q.eq("shipping_profile_id", pr.id);
      const { count } = await q;
      productCounts[pr.id] = count ?? 0;
    })
  );
  return {
    profiles,
    pickups: (pk.data || []) as PickupRow[],
    parcels: (pc.data || []).map((r: any) => ({
      ...r,
      length_cm: Number(r.length_cm),
      width_cm: Number(r.width_cm),
      height_cm: Number(r.height_cm),
      weight_kg: Number(r.weight_kg),
    })) as ParcelRow[],
    productCounts,
  };
}

/**
 * First-time setup: saves the store's own country, then creates what starterShippingPlan returns
 * (a domestic zone and optionally Rest of world, each with a rate switched off at 0).
 */
export async function createDefaultShipping(
  supabase: SupabaseClient,
  storeId: string,
  country: string,
  opts: { restOfWorld: boolean; locale?: string }
) {
  const plan = starterShippingPlan(country, { restOfWorld: opts.restOfWorld, locale: opts.locale });
  const { error: se } = await supabase.from("stores").update({ country: plan.storeCountry }).eq("id", storeId);
  if (se) throw new Error(se.message);
  const { data: profile, error: pe } = await supabase
    .from("shipping_profiles")
    .insert({ store_id: storeId, ...plan.profile })
    .select("id")
    .single();
  if (pe) throw new Error(pe.message);
  for (const z of plan.zones) {
    const { data: zone, error: ze } = await supabase
      .from("shipping_zones")
      .insert({ profile_id: profile.id, name: z.name, countries: z.countries, postcode_patterns: [], position: z.position })
      .select("id")
      .single();
    if (ze) throw new Error(ze.message);
    const { error: re } = await supabase.from("shipping_rates").insert({ zone_id: zone.id, ...z.rate });
    if (re) throw new Error(re.message);
  }
}

/** The merchant's browser language; "en" while rendering on the server. */
export function browserLocale(): string {
  return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en";
}

/** Money in the store currency, formatted for the merchant's browser language. */
export function formatMoney(currency: string | null | undefined, value: number): string {
  if (!currency) return value.toFixed(2);
  try {
    return new Intl.NumberFormat(browserLocale(), { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** Next position for a new zone or rate: one past the highest, so gaps or ties never collide. */
export function nextPosition(items: { position: number }[]): number {
  return items.reduce((max, x) => Math.max(max, Number(x.position) || 0), -1) + 1;
}

export const RATE_KIND_LABELS: Record<RateRow["kind"], string> = {
  flat: "Flat rate",
  weight: "By weight",
  price: "By order value",
  free_over: "Free over a threshold",
  local_delivery: "Local delivery",
  pickup: "Pickup",
};
