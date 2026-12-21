/**
 * Accepted offers, for Batch 2 checkout. Server only (service-role client).
 * Checkout must take the price from here and never from the cart.
 *
 * Lifecycle:
 *   accepted  --reserveAcceptedOffer-->  reserved   (checkout started; one conditional UPDATE, so two
 *                                                    checkouts can never both win the same offer)
 *   reserved  --markOfferUsed-------->   used       (Stripe: checkout.session.completed)
 *   reserved  --releaseReservedOffer->   accepted   (session expired, payment failed, refund, or the
 *                                                    Stripe session could not be created)
 * A reservation older than RESERVATION_MINUTES is released on the next read, so a missed webhook never
 * strands an offer. An offer is always scoped to (storeId, itemId), so a token for one stall or item never
 * prices another. The price applies to quantity 1 at min(offer, current item price) (resolveOfferLinePricing).
 * Every function takes the service-role client. markOfferUsed and reserveAcceptedOffer also need the offer
 * to be unexpired; the buyer's token is checked against the thread's token_version, so a revoked link prices nothing.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseChatToken } from "./chatToken";

/** A held offer is let go after this long if the Stripe session never reported back (B2 Checkout sessions last 45 min, so this must stay longer). */
export const RESERVATION_MINUTES = 60;

export interface AcceptedOfferRecord {
  offerId: string;
  storeId: string;
  itemId: string;
  /** The Colour / Size the price was agreed for. Null for an item without variants. */
  variantId: string | null;
  /** The stall thread: the stable id of this buyer for this item. */
  buyerId: string;
  buyerEmail: string | null;
  buyerName: string | null;
  pricePence: number;
  expiresAt: string;
}

/**
 * Pure pricing helper: an accepted offer applies to quantity 1 at min(offer, current item price).
 */
export function resolveOfferLinePricing(
  currentItemPriceMinor: number,
  offerPriceMinor: number
): { unitMinor: number; quantity: 1 } {
  const safeCurrent = Math.max(0, Math.round(currentItemPriceMinor));
  const safeOffer = Math.max(0, Math.round(offerPriceMinor));
  return { unitMinor: Math.min(safeOffer, safeCurrent), quantity: 1 };
}

/** Lets go of reservations whose checkout never reported back. */
async function releaseStale(admin: SupabaseClient, scope: { threadId?: string; offerId?: string }) {
  let query = admin
    .from("stall_offers")
    .update({ status: "accepted", reserved_order_id: null, reserved_at: null })
    .eq("status", "reserved")
    .lt("reserved_at", new Date(Date.now() - RESERVATION_MINUTES * 60_000).toISOString());
  if (scope.threadId) query = query.eq("thread_id", scope.threadId);
  if (scope.offerId) query = query.eq("id", scope.offerId);
  await query.select("id");
}

async function accepted(
  admin: SupabaseClient,
  input: { storeId: string; itemId: string; buyerId: string; tokenVersion?: number }
): Promise<AcceptedOfferRecord | null> {
  await releaseStale(admin, { threadId: input.buyerId });
  let query = admin
    .from("stall_offers")
    .select("id, amount_pence, expires_at, variant_id, stall_threads!inner(store_id, buyer_email, buyer_name, token_version)")
    .eq("thread_id", input.buyerId)
    .eq("product_id", input.itemId)
    .eq("stall_threads.store_id", input.storeId);
  if (input.tokenVersion !== undefined) query = query.eq("stall_threads.token_version", input.tokenVersion);
  const { data } = await query
    .eq("status", "accepted")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const thread = data.stall_threads as unknown as { buyer_email: string | null; buyer_name: string | null };
  return {
    offerId: data.id,
    storeId: input.storeId,
    itemId: input.itemId,
    variantId: (data.variant_id as string | null | undefined) ?? null,
    buyerId: input.buyerId,
    buyerEmail: thread.buyer_email,
    buyerName: thread.buyer_name,
    pricePence: data.amount_pence,
    expiresAt: data.expires_at,
  };
}

export async function getAcceptedOfferPricePence(
  admin: SupabaseClient,
  input: { storeId: string; itemId: string; buyerId: string }
): Promise<number | null> {
  return (await accepted(admin, input))?.pricePence ?? null;
}

/** `token` is the buyer's signed chat token, kept on their cart line. */
export async function getAcceptedOfferByToken(
  admin: SupabaseClient,
  input: { storeId: string; itemId: string; token: unknown }
): Promise<AcceptedOfferRecord | null> {
  const parsed = parseChatToken(input.token);
  return parsed
    ? accepted(admin, { storeId: input.storeId, itemId: input.itemId, buyerId: parsed.threadId, tokenVersion: parsed.version })
    : null;
}

/** The thread of an offer, only when that thread belongs to this stall: the store half of every scope check. */
async function threadInStore(admin: SupabaseClient, offerId: string, storeId: string): Promise<string | null> {
  const { data } = await admin
    .from("stall_offers")
    .select("thread_id, stall_threads!inner(store_id)")
    .eq("id", offerId)
    .eq("stall_threads.store_id", storeId)
    .maybeSingle();
  return data?.thread_id ?? null;
}

/**
 * Hold the offer for one checkout. A single conditional UPDATE (accepted, not expired, this item):
 * false when no row matched, whether it was used, reserved, expired, or belongs to another stall or item.
 */
export async function reserveAcceptedOffer(
  admin: SupabaseClient,
  input: { offerId: string; storeId: string; itemId: string; orderId: string }
): Promise<boolean> {
  await releaseStale(admin, { offerId: input.offerId });
  const threadId = await threadInStore(admin, input.offerId, input.storeId);
  if (!threadId) return false;
  const { data } = await admin
    .from("stall_offers")
    .update({ status: "reserved", reserved_order_id: input.orderId, reserved_at: new Date().toISOString() })
    .eq("id", input.offerId)
    .eq("thread_id", threadId)
    .eq("product_id", input.itemId)
    .eq("status", "accepted")
    .gt("expires_at", new Date().toISOString())
    .select("id");
  return Boolean(data?.length);
}

/** Call once when the order is paid. Only a reserved, unexpired offer can be used. */
export async function markOfferUsed(
  admin: SupabaseClient,
  input: { offerId: string; storeId: string; itemId?: string }
): Promise<boolean> {
  const threadId = await threadInStore(admin, input.offerId, input.storeId);
  if (!threadId) return false;
  let query = admin
    .from("stall_offers")
    .update({ status: "used" })
    .eq("id", input.offerId)
    .eq("thread_id", threadId)
    .eq("status", "reserved")
    .gt("expires_at", new Date().toISOString());
  if (input.itemId) query = query.eq("product_id", input.itemId);
  const { data } = await query.select("id");
  return Boolean(data?.length);
}

/** Put a reserved offer back to accepted (session expired, payment failed, refunded). */
export async function releaseReservedOffer(
  admin: SupabaseClient,
  input: { offerId: string; storeId: string; orderId?: string }
): Promise<boolean> {
  const threadId = await threadInStore(admin, input.offerId, input.storeId);
  if (!threadId) return false;
  let query = admin
    .from("stall_offers")
    .update({ status: "accepted", reserved_order_id: null, reserved_at: null })
    .eq("id", input.offerId)
    .eq("thread_id", threadId)
    .eq("status", "reserved");
  if (input.orderId) query = query.eq("reserved_order_id", input.orderId);
  const { data } = await query.select("id");
  return Boolean(data?.length);
}
