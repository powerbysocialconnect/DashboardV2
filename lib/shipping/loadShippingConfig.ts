import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShippingProfile } from "./types";

/** Countries checkout allowed before shipping zones existed. */
export const LEGACY_SHIPPING_COUNTRIES = ["GB", "IE"];
export const LEGACY_FREE_RATE_ID = "legacy-free";

/**
 * Stores that have not set up shipping v2 keep today's behaviour:
 *  - legacy shipping_methods → one GB/IE zone with those flat rates (same ids, so old clients still match);
 *  - no methods at all → one GB/IE zone with a single free "Shipping" rate (what checkout charged before).
 */
export function buildLegacyProfiles(
  methods: { id: string; name: string | null; rate: number | string | null; estimated_days: string | null; active: boolean | null; sort_order: number | null }[]
): ShippingProfile[] {
  const active = methods.filter((m) => m.active !== false);
  const rates =
    active.length > 0
      ? active.map((m, i) => ({
          id: m.id,
          name: (m.name || "").trim() || "Shipping",
          kind: "flat",
          amount: Math.max(0, Number(m.rate) || 0),
          min_value: null,
          max_value: null,
          free_over_amount: null,
          estimated_days: m.estimated_days,
          pickup_location_id: null,
          active: true,
          position: m.sort_order ?? i,
        }))
      : [
          {
            id: LEGACY_FREE_RATE_ID,
            name: "Shipping",
            kind: "flat",
            amount: 0,
            min_value: null,
            max_value: null,
            free_over_amount: null,
            estimated_days: null,
            pickup_location_id: null,
            active: true,
            position: 0,
          },
        ];
  return [
    {
      id: "legacy",
      is_default: true,
      zones: [{ id: "legacy-zone", name: "UK & Ireland", countries: LEGACY_SHIPPING_COUNTRIES, postcode_patterns: [], position: 0, rates }],
    },
  ];
}

/** Server-side (service role) load of a store's shipping setup. */
export async function loadShippingConfig(
  admin: Pick<SupabaseClient, "from">,
  storeId: string
): Promise<ShippingProfile[]> {
  const { data: profiles, error } = await admin
    .from("shipping_profiles")
    .select(
      "id, is_default, shipping_zones(id, name, countries, postcode_patterns, position, shipping_rates(id, name, kind, amount, min_value, max_value, free_over_amount, estimated_days, pickup_location_id, active, position))"
    )
    .eq("store_id", storeId);

  if (error) throw new Error(`shipping config: ${error.message}`);

  if (profiles && profiles.length > 0) {
    return profiles.map((p: any) => ({
      id: p.id,
      is_default: Boolean(p.is_default),
      zones: (p.shipping_zones || []).map((z: any) => ({
        id: z.id,
        name: z.name,
        countries: z.countries || [],
        postcode_patterns: z.postcode_patterns || [],
        position: z.position ?? 0,
        rates: (z.shipping_rates || []).map((r: any) => ({ ...r, position: r.position ?? 0 })),
      })),
    }));
  }

  const { data: methods } = await admin
    .from("shipping_methods")
    .select("id, name, rate, estimated_days, active, sort_order")
    .eq("store_id", storeId);
  return buildLegacyProfiles(methods || []);
}
