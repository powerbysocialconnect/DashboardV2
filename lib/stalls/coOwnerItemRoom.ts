/**
 * A co-owner keeps the stall screens after a stall becomes a store. Their item room is the Store plan's
 * (the same entitlement the database enforces on insert), not the old stall plan's.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { readStallUpgrade, type StallItemRoom, type StallStoreLike } from "./plans";

/** Null for a stall, and for a store that never was one. `row` is the store as saved, not the stall screens' copy. */
export async function coOwnerItemRoom(
  admin: SupabaseClient,
  storeId: string,
  row: (StallStoreLike & { stall_upgrade?: unknown }) | null | undefined
): Promise<StallItemRoom | null> {
  if (!readStallUpgrade(row)) return null;
  const { maxProducts } = await getStoreEntitlements(admin, storeId, row?.current_plan_name);
  return { maxItems: maxProducts };
}
