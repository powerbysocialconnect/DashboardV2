import { SupabaseClient } from "@supabase/supabase-js";
import Stripe from "stripe";

function extractPaymentIntentId(obj: Record<string, unknown>): string | null {
  const raw = obj.payment_intent;
  if (typeof raw === "string" && raw.startsWith("pi_")) return raw;
  if (raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string") {
    const id = (raw as { id: string }).id;
    if (id.startsWith("pi_")) return id;
  }
  if (typeof obj.id === "string" && obj.id.startsWith("pi_")) return obj.id;
  return null;
}

/**
 * Resolve { storeId, orderId } from a Stripe event (platform or Connect).
 *
 * Strategy:
 * 1. Determine storeId from metadata.store_id or event.account -> stores.stripe_account_id.
 * 2. Determine orderId from metadata.order_id; if absent, look up orders by
 *    stripe_session_id (checkout.session.*) or stripe_payment_intent_id
 *    (payment_intent.* / charge.*), scoped to storeId when already known.
 */
export async function resolveStoreFromStripeEvent(
  supabase: SupabaseClient,
  event: Stripe.Event
): Promise<{ storeId: string; orderId: string | null } | null> {
  const obj = event.data.object as unknown as Record<string, unknown>;
  const metadata = (obj.metadata as Record<string, string> | undefined) ?? {};

  let storeId: string | null = metadata.store_id || null;
  let orderId: string | null = metadata.order_id || null;

  if (!storeId && event.account) {
    const { data: store, error } = await supabase
      .from("stores")
      .select("id")
      .eq("stripe_account_id", event.account)
      .maybeSingle();

    if (error) throw error;
    if (store?.id) {
      storeId = store.id;
    }
  }

  // Resolve orderId via session id when still unknown
  if (!orderId && event.type.startsWith("checkout.session.") && typeof obj.id === "string") {
    let query = supabase
      .from("orders")
      .select("id, store_id")
      .eq("stripe_session_id", obj.id);
    if (storeId) query = query.eq("store_id", storeId);
    const { data: order, error } = await query.maybeSingle();
    if (error) throw error;
    if (order) {
      orderId = order.id;
      storeId = storeId || order.store_id;
    }
  }

  // Resolve orderId via payment_intent id (covers charge.refunded, payment_intent.*, etc.)
  const piId = extractPaymentIntentId(obj);
  if (!orderId && piId) {
    let query = supabase
      .from("orders")
      .select("id, store_id")
      .eq("stripe_payment_intent_id", piId);
    if (storeId) query = query.eq("store_id", storeId);
    const { data: order, error } = await query.maybeSingle();
    if (error) throw error;
    if (order) {
      orderId = order.id;
      storeId = storeId || order.store_id;
    }
  }

  if (storeId) {
    return { storeId, orderId };
  }

  console.warn(
    `[resolveStoreFromStripeEvent] Could not resolve store for ${event.type} (${event.id})`
  );
  return null;
}
