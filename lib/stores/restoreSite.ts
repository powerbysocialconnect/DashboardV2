import type { SupabaseClient } from "@supabase/supabase-js";
import type { ResumeResult } from "@/lib/billing/closeSiteSubscription";

/** The fields of a site that is out of the Trash but has no paid plan. Paying for a plan clears them. */
export function offlineUntilPaid(nowIso: string) {
  return {
    billing_status: "suspended",
    // Counted from now, or the daily job would put the site straight back in the Trash.
    suspended_at: nowIso,
    is_disabled: true,
    disabled_reason: "unpaid",
  };
}

/** True when a restored site must wait for a plan: its subscription ended while it was closed. */
export async function needsPlanAfterRestore(
  admin: Pick<SupabaseClient, "rpc">,
  store: { id: string; owner_id: string | null; billing_status: string | null },
  resumed: ResumeResult
): Promise<boolean> {
  if (store.billing_status === "suspended") return true;
  // Given for free by our team.
  if (store.billing_status === "free" || store.billing_status === "grace") return false;
  if (resumed.state !== "ended" || !store.owner_id) return false;
  const { data, error } = await admin.rpc("get_effective_access_plan", {
    p_user_id: store.owner_id,
    p_store_id: store.id,
  });
  if (error) throw error;
  return !data;
}
