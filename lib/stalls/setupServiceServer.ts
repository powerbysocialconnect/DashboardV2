import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { formatStallMoney, type StallCurrency } from "./currencies";
import {
  computeAccessUntil,
  findActiveStallSetupRequest,
  formatStallHistoryLine,
  isFounderForStallOverride,
  normalizeStallSetupPackage,
  sanitizeSetupNotes,
  STALL_SETUP_MAX_ITEMS_PER_REQUEST,
  STALL_SETUP_METADATA_TYPE,
  stallSetupPackageLabel,
  type StallOwnerHistoryItem,
  type StallSetupPackage,
  type StallSetupRequestRow,
} from "./setupService";

const REQUEST_COLUMNS =
  "id, store_id, owner_id, stripe_session_id, stripe_payment_intent_id, amount_minor, currency, package, items_added_by_admin, notes, status, paid_at, access_until, started_at, completed_at, completed_by, closed_at, closed_by, is_founder_override, override_reason, override_by, created_at, updated_at";

export interface StallSetupPriceInfo {
  package: StallSetupPackage;
  priceId: string;
  unitAmount: number;
  currency: string;
  formatted: string;
}

export interface StallSetupPrices {
  items: StallSetupPriceInfo | null;
  styled: StallSetupPriceInfo | null;
}

async function retrieveSetupPrice(
  stripe: Stripe,
  pkg: StallSetupPackage,
  envValue: string | undefined
): Promise<StallSetupPriceInfo | null> {
  const priceId = (envValue ?? "").trim();
  if (!priceId) return null;
  try {
    const price = await stripe.prices.retrieve(priceId);
    if (!price.active || price.type !== "one_time" || typeof price.unit_amount !== "number") {
      return null;
    }
    const rawCurrency = (price.currency || "gbp").toUpperCase();
    const currency: StallCurrency =
      rawCurrency === "USD" || rawCurrency === "EUR" ? rawCurrency : "GBP";
    return {
      package: pkg,
      priceId: price.id,
      unitAmount: price.unit_amount,
      currency,
      formatted: formatStallMoney(price.unit_amount, currency),
    };
  } catch (err) {
    console.error(`[stall-setup-service] failed to retrieve Stripe ${pkg} price:`, err instanceof Error ? err.message : "unknown");
    return null;
  }
}

/**
 * Fetches both Stripe setup prices configured in STRIPE_STALL_SETUP_PRICE (£39 items-only)
 * and STRIPE_STALL_SETUP_STYLED_PRICE (£70 setup + styling). Never hardcodes a price amount.
 */
export async function getStallSetupPrices(stripe: Stripe): Promise<StallSetupPrices> {
  const [items, styled] = await Promise.all([
    retrieveSetupPrice(stripe, "items", process.env.STRIPE_STALL_SETUP_PRICE),
    retrieveSetupPrice(stripe, "styled", process.env.STRIPE_STALL_SETUP_STYLED_PRICE),
  ]);
  return { items, styled };
}

export async function getStallSetupPrice(
  stripe: Stripe,
  pkg: StallSetupPackage = "items"
): Promise<StallSetupPriceInfo | null> {
  return retrieveSetupPrice(
    stripe,
    pkg,
    pkg === "styled"
      ? process.env.STRIPE_STALL_SETUP_STYLED_PRICE
      : process.env.STRIPE_STALL_SETUP_PRICE
  );
}

export async function loadStallSetupRequests(
  admin: SupabaseClient,
  storeId: string
): Promise<StallSetupRequestRow[]> {
  const { data, error } = await admin
    .from("stall_setup_requests")
    .select(REQUEST_COLUMNS)
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) {
    console.error("[stall-setup-service] failed to load requests:", error.message);
    return [];
  }
  return (data ?? []) as StallSetupRequestRow[];
}

export async function hasActiveStallSetupAccess(
  admin: SupabaseClient,
  storeId: string,
  actor?: { id?: string | null; email?: string | null; is_admin?: boolean | null } | null,
  now: Date = new Date()
): Promise<{ active: boolean; request: StallSetupRequestRow | null }> {
  const { data, error } = await admin
    .from("stall_setup_requests")
    .select(REQUEST_COLUMNS)
    .eq("store_id", storeId)
    .in("status", ["paid", "in_progress"])
    .gt("access_until", now.toISOString())
    .order("access_until", { ascending: false })
    .limit(5);

  if (error) {
    console.error("[stall-setup-service] access check query failed:", error.message);
    return { active: false, request: null };
  }
  // Always pass an actor context so founder-override rows fail closed unless the
  // current user is the exact founder who created that override.
  const actorCtx = {
    userId: actor?.id ?? null,
    isFounder: actor ? isFounderForStallOverride(actor) : false,
  };
  const active = findActiveStallSetupRequest((data ?? []) as StallSetupRequestRow[], now, actorCtx);
  return { active: Boolean(active), request: active };
}

/**
 * Webhook handler for checkout.session.completed (and async_payment_succeeded).
 * Strictly idempotent on stripe_session_id: replayed webhooks return { handled: true, created: false }.
 */
export async function handleStallSetupServiceCheckout(
  admin: SupabaseClient,
  session: Stripe.Checkout.Session,
  now: Date = new Date()
): Promise<{ handled: boolean; created: boolean; requestId?: string }> {
  if (session.metadata?.type !== STALL_SETUP_METADATA_TYPE) {
    return { handled: false, created: false };
  }
  if (session.payment_status && session.payment_status !== "paid") {
    return { handled: true, created: false };
  }

  const storeId = (session.metadata?.store_id ?? "").trim();
  const ownerId = (session.metadata?.owner_id ?? "").trim();
  if (!storeId || !ownerId) {
    console.error("[stall-setup-service] webhook session missing store_id or owner_id:", session.id);
    return { handled: true, created: false };
  }

  const paidAtIso = now.toISOString();
  const accessUntilIso = computeAccessUntil(now);
  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  const notes = sanitizeSetupNotes(session.metadata?.notes ?? null);
  const pkg: StallSetupPackage = normalizeStallSetupPackage(session.metadata?.package) ?? "items";

  const { data, error } = await admin
    .from("stall_setup_requests")
    .insert({
      store_id: storeId,
      owner_id: ownerId,
      stripe_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId,
      amount_minor: typeof session.amount_total === "number" ? session.amount_total : null,
      currency: (session.currency || "gbp").toUpperCase(),
      package: pkg,
      items_added_by_admin: 0,
      notes,
      status: "paid",
      paid_at: paidAtIso,
      access_until: accessUntilIso,
      updated_at: paidAtIso,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { handled: true, created: false };
    }
    if (error.code === "23503") {
      console.warn(
        "[stall-setup-service] stall or owner deleted before webhook landed; skipping request creation:",
        session.id
      );
      return { handled: true, created: false };
    }
    throw new Error(`Failed to create stall_setup_requests row: ${error.message}`);
  }

  // Record a History entry for visibility (non-fatal if logging fails).
  const { error: logErr } = await admin.from("store_admin_actions").insert({
    store_id: storeId,
    action_type: "stall_setup_booked",
    action_details: {
      what: `Booked ${stallSetupPackageLabel(pkg)}`,
      package: pkg,
      request_id: data.id,
      stripe_session_id: session.id,
    },
    admin_user_id: ownerId,
  });
  if (logErr) {
    console.error("[stall-setup-service] history log failed:", logErr.message);
  }

  return { handled: true, created: true, requestId: data.id as string };
}

/**
 * Atomically claims one slot out of the 20-item admin cap for a paid setup request.
 * Returns true if the slot was claimed, false if the cap was reached or the request is no longer active.
 */
export async function claimStallSetupItemSlot(
  admin: SupabaseClient,
  requestId: string,
  maxItems: number = STALL_SETUP_MAX_ITEMS_PER_REQUEST
): Promise<boolean> {
  const { data, error } = await admin.rpc("claim_stall_setup_item_slot", {
    p_request_id: requestId,
    p_max_items: maxItems,
  });
  if (error) {
    console.error("[stall-setup-service] failed to claim item slot:", error.message);
    return false;
  }
  return data === true;
}

/** Releases a previously claimed item slot if the subsequent product insert fails. */
export async function releaseStallSetupItemSlot(
  admin: SupabaseClient,
  requestId: string
): Promise<void> {
  const { error } = await admin.rpc("release_stall_setup_item_slot", {
    p_request_id: requestId,
  });
  if (error) {
    console.error("[stall-setup-service] failed to release item slot:", error.message);
  }
}

/**
 * Closes any active setup request matching a refunded or disputed Stripe PaymentIntent,
 * immediately ending admin-edit access. Returns true if a setup request was closed.
 */
export async function revokeStallSetupServiceByPaymentIntent(
  admin: SupabaseClient,
  paymentIntentId: string,
  reason: "refunded" | "disputed",
  now: Date = new Date()
): Promise<boolean> {
  const pi = paymentIntentId.trim();
  if (!pi) return false;

  const { data: rows, error } = await admin
    .from("stall_setup_requests")
    .select("id, store_id, owner_id, status")
    .eq("stripe_payment_intent_id", pi)
    .in("status", ["paid", "in_progress"]);

  if (error) {
    console.error("[stall-setup-service] revoke lookup failed:", error.message);
    return false;
  }
  if (!rows || rows.length === 0) return false;

  const nowIso = now.toISOString();
  const ids = (rows as Array<{ id: string }>).map((r) => r.id);
  const { error: updateErr } = await admin
    .from("stall_setup_requests")
    .update({
      status: "closed",
      closed_at: nowIso,
      access_until: nowIso,
      updated_at: nowIso,
    })
    .in("id", ids)
    .in("status", ["paid", "in_progress"]);

  if (updateErr) {
    console.error("[stall-setup-service] revoke update failed:", updateErr.message);
    return false;
  }

  const what =
    reason === "refunded"
      ? "Setup payment refunded; team access ended"
      : "Setup payment disputed; team access ended";
  for (const row of rows as Array<{ id: string; store_id: string; owner_id: string }>) {
    const { error: logErr } = await admin.from("store_admin_actions").insert({
      store_id: row.store_id,
      action_type: "stall_setup_revoked",
      action_details: { what, request_id: row.id, payment_intent_id: pi, reason },
      admin_user_id: row.owner_id,
    });
    if (logErr) {
      console.error("[stall-setup-service] revoke history log failed:", logErr.message);
    }
  }

  return true;
}

const OWNER_VISIBLE_ACTION_TYPES = [
  "admin_edit",
  "admin_edit_started",
  "admin_edit_ended",
  "stall_setup_done",
  "founder_override_edit_started",
];

/** Loads owner-visible "Changed by PixeoCommerce" history lines for a stall. */
export async function loadOwnerStallHistory(
  admin: SupabaseClient,
  storeId: string
): Promise<StallOwnerHistoryItem[]> {
  const { data, error } = await admin
    .from("store_admin_actions")
    .select("id, action_type, action_details, created_at")
    .eq("store_id", storeId)
    .in("action_type", OWNER_VISIBLE_ACTION_TYPES)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("[stall-setup-service] failed to load history:", error.message);
    return [];
  }

  return (
    (data ?? []) as Array<{
      id: string;
      action_type: string;
      action_details?: Record<string, unknown> | null;
      created_at: string;
    }>
  ).map(formatStallHistoryLine);
}
