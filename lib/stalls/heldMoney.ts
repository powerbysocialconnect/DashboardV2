import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "./openPayouts";

/**
 * The shops whose money we are holding now: stall orders not yet paid out, including open bank disputes (a
 * lost one is finished). Ordinary store orders are paid straight into the owner's own Stripe, so there is
 * nothing of theirs to freeze.
 */
export async function storesWithHeldMoney(admin: SupabaseClient, storeIds: string[]): Promise<Set<string>> {
  if (storeIds.length === 0) return new Set();
  const { data, error } = await allRows<{ store_id: string }>((from, to) =>
    admin
      .from("orders")
      .select("store_id")
      .in("store_id", storeIds)
      .eq("is_stall_order", true)
      .in("payout_status", ["held", "frozen", "releasing", "disputed"])
      .is("lost_dispute_id", null)
      .order("id")
      .range(from, to)
  );
  if (error) throw new Error(`Could not check held payouts: ${error.message}`);
  return new Set(data.map((row) => row.store_id));
}
