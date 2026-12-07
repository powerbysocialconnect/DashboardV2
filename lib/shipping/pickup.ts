/** Text for a chosen pickup point, kept on the Stripe session so order emails and the order show it. */
export interface PickupLocationRow {
  id: string;
  name: string;
  address?: Record<string, unknown> | null;
  instructions?: string | null;
}

export function pickupSummary(loc: PickupLocationRow): string {
  const a = (loc.address || {}) as Record<string, unknown>;
  const parts = [a.line1, a.line2, a.city, a.postcode]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  return [loc.name.trim(), parts.join(", ")].filter(Boolean).join(" — ");
}

export function pickupMetadata(rateName: string, loc: PickupLocationRow | null): Record<string, string> {
  if (!loc) return {};
  return {
    pickup_location_id: loc.id.slice(0, 64),
    shipping_method: `${rateName}: ${pickupSummary(loc)}`.slice(0, 500),
    ...(loc.instructions ? { pickup_instructions: loc.instructions.slice(0, 500) } : {}),
  };
}
