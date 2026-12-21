/** Whether the buyer's bank is disputing a payment right now. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";

/**
 * Asked of Stripe itself, because our own records miss some: Store orders do not record disputes, and an order that
 * was already refunded keeps that status. A bank's early question counts too, since a refund next to it can pay the
 * buyer twice. When Stripe cannot be reached this throws, so the caller stops instead of guessing.
 */
export async function hasOpenDispute(
  admin: SupabaseClient,
  order: { store_id: string; is_stall_order: boolean; stripe_payment_intent_id: string | null }
): Promise<boolean> {
  if (!order.stripe_payment_intent_id) return false;
  let on: { stripeAccount: string } | undefined;
  if (!order.is_stall_order) {
    const store = await admin.from("stores").select("stripe_account_id").eq("id", order.store_id).maybeSingle();
    if (store.error) throw store.error;
    if (!store.data?.stripe_account_id) throw new Error("Cannot check for a bank dispute: the store is not connected to Stripe");
    on = { stripeAccount: store.data.stripe_account_id };
  }
  const disputes = await stripe.disputes.list({ payment_intent: order.stripe_payment_intent_id, limit: 100 }, on);
  return disputes.data.some((d) => !["won", "lost", "warning_closed"].includes(d.status));
}
