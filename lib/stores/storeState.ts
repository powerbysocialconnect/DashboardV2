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
}

export function isPasswordProtected(store: StoreStateFields): boolean {
  return store.access_mode === "password";
}

export function getEffectiveState(store: StoreStateFields): EffectiveStoreState {
  if (store.public_status === "trashed") return "trashed";
  if (store.billing_status === "suspended") return "suspended_unpaid";
  if (store.is_disabled) return "disabled";
  if (store.public_status === "paused_full") return "paused_full";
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
