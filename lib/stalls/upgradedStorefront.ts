/**
 * The cart of a store that was a stall keeps the stall's look, but it is paid through store checkout.
 * This reads the store's postage in the shape the stall pages already draw.
 */
import type { ShippingProfile } from "@/lib/shipping/types";
import type { SellerShippingService, StallShippingConfig } from "./shipping";

const rateName = (s: SellerShippingService) => `${s.carrierName ?? ""} ${s.serviceName ?? ""}`.trim();

/** Carrier, speed and tracking come back from the saved stall service with the same name. Prices are the store's. */
export function upgradedPostageService(
  saved: readonly SellerShippingService[],
  rate: { id: string; name: string; amountMinor: number; days?: string | null }
): SellerShippingService {
  const match = saved.find((s) => rateName(s).toLowerCase() === rate.name.trim().toLowerCase());
  return {
    ...(match ?? { carrierName: "", serviceName: rate.name, speed: "Standard" as const, tracked: false }),
    id: rate.id,
    priceMinor: rate.amountMinor,
    ...(rate.days ? { days: rate.days } : {}),
  } as SellerShippingService;
}

/** What item pages quote as postage: the default delivery profile's flat rates for the store's country. */
export function upgradedStallShipping(saved: StallShippingConfig, profiles: readonly ShippingProfile[]): StallShippingConfig {
  const profile = profiles.find((p) => p.is_default) ?? profiles[0];
  const zone = profile?.zones.find((z) => z.countries.includes(saved.countryCode)) ?? profile?.zones[0];
  const rates = [...(zone?.rates ?? [])].filter((r) => r.active !== false).sort((a, b) => a.position - b.position);
  const minor = (value: number | string | null) => Math.round((Number(value) || 0) * 100);
  const freeOver = rates.find((r) => r.kind === "free_over" && minor(r.free_over_amount) > 0);
  return {
    ...saved,
    freeOverMinor: freeOver ? minor(freeOver.free_over_amount) : null,
    services: rates
      .filter((r) => r.kind === "flat")
      .map((r) =>
        upgradedPostageService(saved.services, { id: r.id, name: r.name, amountMinor: minor(r.amount), days: r.estimated_days })
      ),
  };
}
