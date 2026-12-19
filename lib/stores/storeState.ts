import { getPlan } from "@/lib/billing/plans";
import { isStallBlocked } from "@/lib/stalls/moderation";

export type EffectiveStoreState =
  | "active"
  | "paused_checkout"
  | "paused_full"
  | "password_locked"
  | "disabled"
  | "suspended_unpaid"
  | "trashed";

export interface StoreStateFields {
  public_status?: string | null;
  billing_status?: string | null;
  is_disabled?: boolean | null;
  grace_ends_at?: string | null;
  access_mode?: string | null;
  current_plan_name?: string | null;
  trial_ends_at?: string | null;
  created_at?: string | null;
  stall_closed_at?: string | null;
  stall_paused?: boolean | null;
}

export function isStarterSiteExpired(store: StoreStateFields, nowMs = Date.now()): boolean {
  if (getPlan(store.current_plan_name).name !== "starter-site") return false;
  if (store.trial_ends_at) {
    const endMs = new Date(store.trial_ends_at).getTime();
    return Number.isFinite(endMs) && endMs <= nowMs;
  }
  if (store.created_at) {
    const endMs = new Date(store.created_at).getTime() + 90 * 24 * 60 * 60 * 1000;
    return Number.isFinite(endMs) && endMs <= nowMs;
  }
  return false;
}

export function isPasswordProtected(store: StoreStateFields): boolean {
  return store.access_mode === "password";
}

export function getEffectiveState(store: StoreStateFields): EffectiveStoreState {
  if (store.public_status === "trashed") return "trashed";
  if (store.billing_status === "suspended") return "suspended_unpaid";
  if (store.is_disabled) return "disabled";
  if (store.public_status === "paused_full" || isStarterSiteExpired(store) || isStallBlocked(store)) {
    return "paused_full";
  }
  if (isPasswordProtected(store)) return "password_locked";
  if (store.public_status === "paused_checkout") return "paused_checkout";
  return "active";
}

export function isStorePubliclyAccessible(state: EffectiveStoreState): boolean {
  return state === "active" || state === "paused_checkout";
}

export function isBillingGraceExpired(store: StoreStateFields): boolean {
  if (store.billing_status !== "past_due" || !store.grace_ends_at) {
    return false;
  }
  const graceMs = new Date(store.grace_ends_at).getTime();
  return Number.isFinite(graceMs) && graceMs <= Date.now();
}

export function canStoreAcceptCheckout(store: StoreStateFields): {
  allowed: boolean;
  state: EffectiveStoreState;
} {
  const state = getEffectiveState(store);
  if (state !== "active") {
    return { allowed: false, state };
  }
  if (isBillingGraceExpired(store)) {
    return { allowed: false, state: "suspended_unpaid" };
  }
  return { allowed: true, state: "active" };
}
