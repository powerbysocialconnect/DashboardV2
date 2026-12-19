/**
 * The accepted-offer price, for Batch 2 checkout. Server only (service-role client).
 * Checkout must take the price from here and never from the cart.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { threadIdFromToken } from "./chatToken";

export interface AcceptedOffer {
  offerId: string;
  /** The stall thread: the stable id of this buyer for this item. */
  buyerId: string;
  buyerEmail: string;
  buyerName: string;
  pricePence: number;
  expiresAt: string;
}

async function accepted(admin: SupabaseClient, itemId: string, buyerId: string): Promise<AcceptedOffer | null> {
  const { data } = await admin
    .from("stall_offers")
    .select("id, amount_pence, expires_at, stall_threads!inner(buyer_email, buyer_name)")
    .eq("thread_id", buyerId)
    .eq("product_id", itemId)
    .eq("status", "accepted")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const thread = data.stall_threads as unknown as { buyer_email: string; buyer_name: string };
  return {
    offerId: data.id,
    buyerId,
    buyerEmail: thread.buyer_email,
    buyerName: thread.buyer_name,
    pricePence: data.amount_pence,
    expiresAt: data.expires_at,
  };
}

export async function getAcceptedOfferPricePence(admin: SupabaseClient, itemId: string, buyerId: string) {
  return (await accepted(admin, itemId, buyerId))?.pricePence ?? null;
}

/** `token` is the buyer's signed chat token, kept on their cart line. */
export async function getAcceptedOfferByToken(admin: SupabaseClient, input: { itemId: string; token: unknown }) {
  const buyerId = threadIdFromToken(input.token);
  return buyerId ? accepted(admin, input.itemId, buyerId) : null;
}

/** Call once when the order is paid. False when the offer was already used or has gone. */
export async function markOfferUsed(admin: SupabaseClient, offerId: string): Promise<boolean> {
  const { data } = await admin
    .from("stall_offers")
    .update({ status: "used" })
    .eq("id", offerId)
    .eq("status", "accepted")
    .select("id");
  return Boolean(data?.length);
}
