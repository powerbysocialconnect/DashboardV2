import type { SupabaseClient } from "@supabase/supabase-js";
import { logStoreEvent } from "./logStoreEvent";

/** What the shopper chose at checkout, read from the Stripe session metadata. */
export interface DeliveryChoice {
  name: string;
  kind: "pickup" | "shipping";
  estimate: string | null;
  rateId: string | null;
  /** For pickup only: the pickup point and its address, ready to show. */
  pickupPlace: string | null;
}

export const DELIVERY_CHOSEN_EVENT = "order.delivery_chosen";

/**
 * Pickup is decided from the saved rate type (`delivery_kind`) or the chosen pickup point,
 * never from the words in the name. Sessions made before this existed have neither and
 * return null, so their orders look the same as before.
 */
export function deliveryChoiceFromMetadata(md: Record<string, string | null | undefined> | null | undefined): DeliveryChoice | null {
  if (!md) return null;
  const kindFlag = md.delivery_kind;
  const isPickup = kindFlag === "pickup" || Boolean(md.pickup_location_id);
  if (kindFlag !== "pickup" && kindFlag !== "shipping" && !md.pickup_location_id) return null;
  const method = (md.shipping_method || "").trim();
  const name = (md.delivery_name || "").trim() || (isPickup ? method.split(":")[0].trim() : method);
  if (!name) return null;
  const place = isPickup && method.includes(":") ? method.slice(method.indexOf(":") + 1).trim() : "";
  return {
    name,
    kind: isPickup ? "pickup" : "shipping",
    estimate: md.delivery_estimate?.trim() || null,
    rateId: md.shipping_rate_id?.trim() || null,
    pickupPlace: place || null,
  };
}

/** Saves the chosen delivery once per order, even if the same Stripe event arrives again. */
export async function recordDeliveryChoice(
  supabase: SupabaseClient,
  input: { storeId: string; orderId: string; customerId?: string | null; metadata: Record<string, string | null | undefined> | null | undefined }
): Promise<"saved" | "exists" | "none"> {
  const choice = deliveryChoiceFromMetadata(input.metadata);
  if (!choice) return "none";
  const { data: existing } = await supabase
    .from("store_events")
    .select("id")
    .eq("order_id", input.orderId)
    .eq("event_type", DELIVERY_CHOSEN_EVENT)
    .limit(1);
  if (existing && existing.length > 0) return "exists";
  await logStoreEvent(supabase, {
    store_id: input.storeId,
    order_id: input.orderId,
    customer_id: input.customerId ?? null,
    source: "system",
    event_type: DELIVERY_CHOSEN_EVENT,
    event_status: "success",
    payload: {
      method: choice.name,
      kind: choice.kind,
      estimate: choice.estimate,
      rate_id: choice.rateId,
      pickup_place: choice.pickupPlace,
    },
  });
  return "saved";
}

export interface DeliveryDisplay {
  isPickup: boolean;
  /** Label for the cost line by the totals. */
  costLabel: string;
  method: string;
  estimate: string | null;
  pickupPlace: string | null;
}

/** What the order page shows. No saved choice (older orders) gives null: the page stays as it was. */
export function deliveryDisplayFromEvents(
  events: Array<{ event_type: string; payload?: Record<string, unknown> | null }> | null | undefined
): DeliveryDisplay | null {
  const ev = (events || []).find((e) => e.event_type === DELIVERY_CHOSEN_EVENT);
  const p = ev?.payload;
  const method = typeof p?.method === "string" ? p.method.trim() : "";
  if (!ev || !method) return null;
  const isPickup = p?.kind === "pickup";
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    isPickup,
    costLabel: isPickup ? "Collect in store" : `Shipping (${method})`,
    method,
    estimate: str(p?.estimate),
    pickupPlace: str(p?.pickup_place),
  };
}
