import type { SupabaseClient } from "@supabase/supabase-js";
import { isPaidOrderStatus } from "@/lib/stalls/buyerShop";

export const STRIPE_CHECKOUT_SESSION_RE = /^cs_(test|live)_[A-Za-z0-9_]{10,200}$/;
/** Window during which the post-checkout success page may exchange a verified Stripe session_id for the order's claim link. */
const SESSION_CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface SuccessClaimOrder {
  orderId: string;
  token: string;
  orderNumber: string;
}

/**
 * Looks up a paid store order created by the verified Stripe webhook for this exact store and checkout session.
 * Never returns unpaid orders, stall orders, other stores' orders, or stale sessions outside the post-checkout window.
 */
export async function loadClaimableOrderBySession(
  admin: SupabaseClient,
  storeId: string,
  sessionId: unknown,
  now = Date.now()
): Promise<SuccessClaimOrder | null> {
  if (typeof sessionId !== "string") return null;
  const clean = sessionId.trim();
  if (!STRIPE_CHECKOUT_SESSION_RE.test(clean)) return null;

  const { data: order, error } = await admin
    .from("orders")
    .select("id, status_token, payment_status, status, created_at")
    .eq("store_id", storeId)
    .eq("stripe_session_id", clean)
    .eq("is_stall_order", false)
    .maybeSingle();

  if (error || !order || !order.status_token) return null;
  if (!isPaidOrderStatus(order.payment_status, order.status)) return null;
  const createdMs = Date.parse(String(order.created_at ?? ""));
  if (Number.isNaN(createdMs) || now - createdMs > SESSION_CLAIM_WINDOW_MS) return null;

  return {
    orderId: order.id as string,
    token: order.status_token as string,
    orderNumber: `#${String(order.id).slice(0, 8).toUpperCase()}`,
  };
}
