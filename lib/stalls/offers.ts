/**
 * PixeoCommerce Stalls — B3 Offer Contract & Local Stub (merge-trivial with feat/stalls-b3-messages).
 *
 * Lifecycle (Sage B3 review contract):
 * 1. Checkout validates token scoped to (storeId, itemId) via getAcceptedOfferByToken.
 * 2. Offer applies to quantity 1 at min(offerPricePence, currentItemPricePence).
 * 3. Checkout atomically reserves the offer via reserveAcceptedOffer
 *    (conditional UPDATE: status = 'accepted' AND expires_at > now() -> status = 'reserved').
 * 4. Stripe webhook marks it used via markOfferUsed on checkout.session.completed.
 * 5. Stripe webhook releases it back to 'accepted' via releaseReservedOffer on checkout.session.expired
 *    or checkout.session.async_payment_failed (and checkout releases it if Stripe session creation fails).
 *
 * Replaced by Kai's full DB-backed implementation when feat/stalls-b3-messages merges.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AcceptedOfferRecord {
  offerId: string;
  storeId: string;
  itemId: string;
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
  return {
    unitMinor: Math.min(safeOffer, safeCurrent),
    quantity: 1,
  };
}

export async function getAcceptedOfferPricePence(
  _admin: SupabaseClient,
  _input: { storeId: string; itemId: string; buyerId: string }
): Promise<number | null> {
  return null;
}

export async function getAcceptedOfferByToken(
  _admin: SupabaseClient,
  _input: { storeId: string; itemId: string; token: string }
): Promise<AcceptedOfferRecord | null> {
  return null;
}

export async function reserveAcceptedOffer(
  _admin: SupabaseClient,
  _input: { offerId: string; storeId: string; itemId: string; orderId: string }
): Promise<boolean> {
  return false;
}

export async function markOfferUsed(
  _admin: SupabaseClient,
  _input: { offerId: string; storeId: string; itemId?: string }
): Promise<boolean> {
  return false;
}

export async function releaseReservedOffer(
  _admin: SupabaseClient,
  _input: { offerId: string; storeId: string; orderId?: string }
): Promise<boolean> {
  return false;
}
