/**
 * A store that was a stall keeps the stall's postage until its owner saves store rates of their own
 * (stall_upgrade.stallPostage). The stall rule is worked out for the bag and handed to the store's
 * quote as one delivery profile, so checkout, the cart and free delivery codes work as usual.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ShippingProfile } from "@/lib/shipping/types";
import { getStallPlanLimits, readStallUpgrade } from "./plans";
import {
  readStallShippingConfig,
  resolveShippingCaps,
  stallPostageMinor,
  type ShippingCapOverride,
} from "./shipping";

/** Null when the store's own rates apply. `discountedSubtotal` and unit prices are in major units. */
export async function stallPostageProfiles(
  admin: SupabaseClient,
  storeId: string,
  bag: ReadonlyArray<{ productId: string; quantity: number; unitAmount: number }>,
  discountedSubtotal: number
): Promise<ShippingProfile[] | null> {
  const { data: store, error } = await admin
    .from("stores")
    .select("lane, branding, current_plan_name, stall_upgrade, stall_shipping_config, country")
    .eq("id", storeId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the store: ${error.code ?? "unknown"}`);
  const upgraded = readStallUpgrade(store);
  if (!store || !upgraded?.stallPostage) return null;

  const saved = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
  const [products, capRows] = await Promise.all([
    admin
      .from("products")
      .select("id, item_type, postage_price, free_postage")
      .eq("store_id", storeId)
      .in("id", [...new Set(bag.map((l) => l.productId))]),
    admin
      .from("stall_shipping_cap_overrides")
      .select("country_code, carrier_name, service_name, soft_cap_minor, hard_cap_minor")
      .eq("country_code", saved.countryCode),
  ]);
  if (products.error || capRows.error) throw new Error("Could not read the postage settings");

  const limits = getStallPlanLimits(upgraded.plan);
  const byId = new Map((products.data ?? []).map((p) => [p.id as string, p]));
  const lines = bag.map((l) => {
    const product = byId.get(l.productId);
    const digital = product?.item_type === "digital";
    return {
      digital,
      freePostage: limits.freePostageRules && !digital && product?.free_postage === true,
      postageMinor: Math.round(Number(product?.postage_price ?? 0) * 100),
      priceMinor: Math.round(l.unitAmount * 100) * l.quantity,
    };
  });
  const caps: ShippingCapOverride[] = (capRows.data ?? []).map((r) => ({
    countryCode: r.country_code,
    carrierName: r.carrier_name,
    serviceName: r.service_name,
    softCapMinor: r.soft_cap_minor,
    hardCapMinor: r.hard_cap_minor,
  }));

  const rates = (saved.services.length > 0 ? saved.services : [null]).map((service, position) => {
    const raw = stallPostageMinor({
      lines,
      service,
      subtotalMinor: Math.round(discountedSubtotal * 100),
      freeOverMinor: limits.freePostageRules ? saved.freeOverMinor : null,
    });
    const { hardCapMinor } = resolveShippingCaps(
      saved.countryCode,
      service?.carrierName ?? "Other",
      service?.serviceName ?? "Standard domestic postage",
      service?.speed ?? "Standard",
      caps
    );
    return {
      id: service ? `stall:${service.id}` : "stall:standard",
      name: service ? `${service.carrierName ?? ""} ${service.serviceName ?? ""}`.trim() || "Delivery" : "Standard delivery",
      kind: "flat",
      amount: Math.min(raw, hardCapMinor) / 100,
      min_value: null,
      max_value: null,
      free_over_amount: null,
      estimated_days: service?.days ?? null,
      pickup_location_id: null,
      active: true,
      position,
    };
  });

  return [
    {
      id: "stall-postage",
      is_default: true,
      zones: [
        { id: "stall-postage", name: "Home delivery", countries: [saved.countryCode], postcode_patterns: [], position: 0, rates },
      ],
    },
  ];
}
