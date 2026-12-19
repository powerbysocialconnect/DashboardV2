/**
 * PixeoCommerce Stalls — Local B3 Offer Stub (merge-trivial with feat/stalls-b3-messages).
 * Replaced by Kai's full implementation when B3 merges.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AcceptedOfferRecord {
  offerId: string;
  buyerId: string;
  buyerEmail: string | null;
  buyerName: string | null;
  pricePence: number;
  expiresAt: string;
}

export async function getAcceptedOfferPricePence(
  _admin: SupabaseClient,
  _itemId: string,
  _buyerId: string
): Promise<number | null> {
  return null;
}

export async function getAcceptedOfferByToken(
  _admin: SupabaseClient,
  _input: { itemId: string; token: string }
): Promise<AcceptedOfferRecord | null> {
  return null;
}

export async function markOfferUsed(
  _admin: SupabaseClient,
  _offerId: string
): Promise<boolean> {
  return false;
}
