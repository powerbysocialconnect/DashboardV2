import type { SupabaseClient } from "@supabase/supabase-js";
import { canStoreAcceptCheckout, getEffectiveState, isStorePubliclyAccessible } from "@/lib/stores/storeState";

export interface StallSummary {
  name: string;
  subdomain: string;
  custom_domain: string | null;
  /** The shop front can be opened. False when it is closed, paused, locked or in the trash. */
  open: boolean;
  /** Something can be bought there right now. */
  selling: boolean;
}

export async function stallNames(admin: SupabaseClient, ids: string[]) {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map<string, StallSummary>();
  const { data, error } = await admin
    .from("stores")
    .select(
      "id, name, subdomain, custom_domain, public_status, billing_status, is_disabled, grace_ends_at, access_mode, current_plan_name, trial_ends_at, created_at, stall_closed_at, stall_paused"
    )
    .in("id", wanted);
  if (error) throw error;
  return new Map(
    (data ?? []).map((s) => [
      s.id as string,
      {
        name: s.name as string,
        subdomain: s.subdomain as string,
        custom_domain: (s.custom_domain as string | null) ?? null,
        open: isStorePubliclyAccessible(getEffectiveState(s)),
        selling: canStoreAcceptCheckout(s).allowed,
      },
    ])
  );
}
