import type { SupabaseClient } from "@supabase/supabase-js";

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

/** First-time setup: General profile, a United Kingdom zone and a £0 "Standard" flat rate to edit. */
export async function createDefaultShipping(supabase: SupabaseClient, storeId: string) {
  const { data: profile, error: pe } = await supabase
    .from("shipping_profiles")
    .insert({ store_id: storeId, name: "General", is_default: true })
    .select("id")
    .single();
  if (pe) throw new Error(pe.message);
  const { data: zone, error: ze } = await supabase
    .from("shipping_zones")
    .insert({ profile_id: profile.id, name: "United Kingdom", countries: ["GB"], postcode_patterns: [], position: 0 })
    .select("id")
    .single();
  if (ze) throw new Error(ze.message);
  const { error: re } = await supabase
    .from("shipping_rates")
    .insert({ zone_id: zone.id, name: "Standard", kind: "flat", amount: 0, active: true, position: 0 });
  if (re) throw new Error(re.message);
}

export function formatMoney(currency: string | undefined, value: number): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: currency || "GBP" }).format(value);
  } catch {
    return value.toFixed(2);
  }
}

export const RATE_KIND_LABELS: Record<RateRow["kind"], string> = {
  flat: "Flat rate",
  weight: "By weight",
  price: "By order value",
  free_over: "Free over a threshold",
  local_delivery: "Local delivery",
  pickup: "Pickup",
};
