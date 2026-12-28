/**
 * Founder rule: a stall that is on Pro when it becomes a Store keeps its 75 items on the £10 Entry
 * Store plan, which otherwise allows 50. The database decides and records it at the upgrade
 * (stores.stall_upgrade.keptItemLimit, sql/migrations/20261229_stall_pro_keeps_75.sql) and
 * get_store_entitlements applies it; these helpers are the same rule for app code.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const STALL_PRO_KEPT_LIMIT = 75;
/** The only Store plan with a product limit below the kept one; every higher Store plan is unlimited. */
const ENTRY_STORE_SLUG = "starter-store";

/** Whether upgrading this stall now would keep the 75: it is on Pro, and not through a gift that has run out. */
export function proStallKeepsItemLimit(
  stall: { current_plan_name?: string | null; plan_source?: string | null; gifted_until?: string | null },
  now = Date.now()
): boolean {
  if ((stall.current_plan_name ?? "").toLowerCase() !== "stall-pro") return false;
  return !(stall.plan_source === "admin_gift" && stall.gifted_until && Date.parse(stall.gifted_until) <= now);
}

/** The limit recorded at the upgrade, or null. Read problems count as none, so the plan's limit holds. */
export async function readKeptItemLimit(supabase: SupabaseClient, storeId: string): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .from("stores")
      .select("lane, stall_upgrade")
      .eq("id", storeId)
      .maybeSingle();
    if (error || !data || data.lane === "stall") return null;
    const kept = (data.stall_upgrade as { keptItemLimit?: unknown } | null)?.keptItemLimit;
    return typeof kept === "number" ? kept : null;
  } catch {
    return null;
  }
}

/** The plan's limit with the kept one applied. It only ever raises the Entry plan's number. */
export function withKeptItemLimit(
  planSlug: string | null | undefined,
  planMax: number | null,
  kept: number | null | undefined
): number | null {
  if (planMax === null || planSlug !== ENTRY_STORE_SLUG || !kept) return planMax;
  return Math.max(planMax, kept);
}
