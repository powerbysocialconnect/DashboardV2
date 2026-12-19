import { matchZone } from "./zones";
import type { Destination, ShippingProfile } from "./types";

export interface DeliveryRecheck {
  /** "changed": the address Stripe collected falls in a different delivery zone than the one quoted. */
  status: "same" | "changed";
  quotedZone: string | null;
  actualZone: string | null;
  reason: string | null;
}

function label(d: Destination): string {
  return [d.postcode, d.country].filter(Boolean).join(" ") || "an unknown address";
}

/**
 * Stripe locks the shopper's country but not their postcode. When the postcode they enter on Stripe
 * lands in a different delivery zone than the postcode the store quoted, the delivery price may have
 * been too low. This only compares zones (the rate id picked is per zone), so it needs no cart lines.
 * It never changes or blocks a paid order; the caller just flags it for the owner.
 */
export function recheckDeliveryZone(input: {
  profiles: ShippingProfile[];
  quoted: Destination;
  actual: Destination;
}): DeliveryRecheck {
  let quotedZone: string | null = null;
  let actualZone: string | null = null;
  let changed = false;
  for (const profile of input.profiles) {
    const q = matchZone(profile.zones || [], input.quoted);
    const a = matchZone(profile.zones || [], input.actual);
    quotedZone = quotedZone ?? q?.name ?? null;
    actualZone = actualZone ?? a?.name ?? null;
    if ((q?.id ?? null) !== (a?.id ?? null)) {
      changed = true;
      quotedZone = q?.name ?? null;
      actualZone = a?.name ?? null;
      break;
    }
  }
  return {
    status: changed ? "changed" : "same",
    quotedZone,
    actualZone,
    reason: changed
      ? `Delivery was quoted for ${label(input.quoted)} but the address entered at payment is ${label(input.actual)}, which is in a different delivery zone. Check that the delivery charge covers it.`
      : null,
  };
}
