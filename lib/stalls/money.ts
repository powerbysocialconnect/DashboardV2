/**
 * PixeoCommerce Stalls — Server-Side Money Engine (Batch 2, Hardened)
 *
 * Separate charges and transfers:
 * - Buyer pays into PixeoCommerce's platform balance via Stripe Checkout.
 * - Payout is held until buyer taps "All good", or expected delivery + 7 days for tracked and untracked,
 *   or 7 days after payment for digital. Stalls listed in ./noHold are paid out
 *   right after payment instead, through the same release.
 * - Atomic claim (`held` -> `releasing`) before transfer, `transfer_group = order.id`,
 *   existing-transfer check via `stripe.transfers.list`, strict `source_transaction` lookup
 *   (fail if PaymentIntent lookup fails; never transfer from platform balance), and rollback
 *   to prior status on Stripe error.
 * - Buyer order tokens are stored ONLY as sha256 hashes in `stall_order_tokens` (service-role only)
 *   and verified with `crypto.timingSafeEqual`.
 * - Never call held payouts "escrow".
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { normalizeStallCurrency } from "./currencies";
import { sendStallPayoutReleasedEmail } from "./emailTriggers";
import { blockingIssue } from "@/lib/issues/data";
import { hasOpenDispute } from "@/lib/issues/disputes";
import { NOT_RECOVERED } from "@/lib/issues/rules";
import {
  isSelfBoughtStallOrder,
  loadStallOwnerAndCoOwnerIdentities,
  normalizeSelfBuyEmail,
} from "./selfBuy";
import {
  aggregateCheckoutQuantities,
  deriveOrderBuyerToken,
  hashBuyerAccessToken,
  isStorePayoutsFrozen,
  stockKey,
  verifyBuyerAccessTokenHash,
} from "./moneyRules";
export function isCompletedStallSaleRow(row: {
  payment_status?: string | null;
  payout_status?: string | null;
  refunded_amount?: number | string | null;
  refund_status?: string | null;
  issue_refunded_minor?: number | null;
}): boolean {
  if (row.payment_status !== "paid") return false;
  if (row.payout_status !== "released") return false;
  if (Number(row.refunded_amount ?? 0) > 0) return false;
  if (row.refund_status && row.refund_status !== "none") return false;
  if (Number(row.issue_refunded_minor ?? 0) > 0) return false;
  return true;
}

/**
 * Counts completed stall sales for one store: paid stall orders whose payout was released,
 * with no full/partial refund, no open/lost bank dispute (disputes set payout_status to disputed/frozen),
 * and excluding any self-bought orders by the stall owner or current/past co-owners (by account or email).
 * Fails closed by returning { ok: false } on any database or owner/co-owner lookup error.
 */
export async function countCompletedStallSales(
  supabase: SupabaseClient,
  storeId: string
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("orders")
    .select("id, payment_status, payout_status, refunded_amount, refund_status, issue_refunded_minor, buyer_user_id, address")
    .eq("store_id", storeId)
    .eq("is_stall_order", true)
    .eq("payment_status", "paid")
    .eq("payout_status", "released");

  if (error || !Array.isArray(data)) {
    return { ok: false, error: error?.message || "Could not count completed sales." };
  }
  const completed = data.filter((row) => isCompletedStallSaleRow(row));
  if (completed.length === 0) {
    return { ok: true, count: 0 };
  }

  const { data: storeRow, error: storeErr } = await supabase
    .from("stores")
    .select("id, owner_id")
    .eq("id", storeId)
    .maybeSingle();
  if (storeErr || !storeRow) {
    return { ok: false, error: storeErr?.message || "Could not load stall owner." };
  }

  const identities = await loadStallOwnerAndCoOwnerIdentities(
    supabase,
    storeRow as { id: string; owner_id?: string | null },
    { includeEmails: true, includePastCoOwners: true }
  );
  if (!identities.ok) {
    return { ok: false, error: identities.error };
  }

  const count = completed.filter(
    (row) => !isSelfBoughtStallOrder(row as { buyer_user_id?: string | null; address?: unknown }, identities)
  ).length;
  return { ok: true, count };
}

/** Batched completed-sales count per stall for the admin stalls screen (uses the same self-buy exclusions and fails closed to 0 on lookup errors). */
export async function countCompletedStallSalesByStore(
  supabase: SupabaseClient,
  storeIds: string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (storeIds.length === 0) return counts;
  const { data, error } = await supabase
    .from("orders")
    .select("store_id, payment_status, payout_status, refunded_amount, refund_status, issue_refunded_minor, buyer_user_id, address")
    .in("store_id", storeIds)
    .eq("is_stall_order", true)
    .eq("payment_status", "paid")
    .eq("payout_status", "released");
  if (error || !Array.isArray(data)) return counts;

  const rowsByStore = new Map<
    string,
    Array<{ buyer_user_id?: string | null; address?: unknown }>
  >();
  for (const row of data) {
    if (row.store_id && isCompletedStallSaleRow(row)) {
      const list = rowsByStore.get(row.store_id) ?? [];
      list.push(row as { buyer_user_id?: string | null; address?: unknown });
      rowsByStore.set(row.store_id, list);
    }
  }
  const activeStoreIds = [...rowsByStore.keys()];
  if (activeStoreIds.length === 0) return counts;

  const [{ data: storeRows, error: storeErr }, { data: memberRows, error: memberErr }] = await Promise.all([
    supabase.from("stores").select("id, owner_id").in("id", activeStoreIds),
    supabase.from("stall_members").select("store_id, user_id").in("store_id", activeStoreIds).eq("role", "co_owner"),
  ]);
  if (storeErr || memberErr || !Array.isArray(storeRows)) return counts;

  const ownerByStore = new Map<string, string | null>();
  for (const s of storeRows as Array<{ id: string; owner_id?: string | null }>) {
    ownerByStore.set(s.id, s.owner_id ?? null);
  }

  const userIdsByStore = new Map<string, Set<string>>();
  const allUserIds = new Set<string>();
  for (const sid of activeStoreIds) {
    if (!ownerByStore.has(sid)) continue;
    const set = new Set<string>();
    const ownerId = ownerByStore.get(sid);
    if (ownerId && ownerId.trim()) {
      set.add(ownerId.trim());
      allUserIds.add(ownerId.trim());
    }
    userIdsByStore.set(sid, set);
  }
  for (const m of (memberRows ?? []) as Array<{ store_id?: string | null; user_id?: string | null }>) {
    if (!m.store_id || !m.user_id?.trim()) continue;
    const set = userIdsByStore.get(m.store_id);
    if (set) {
      set.add(m.user_id.trim());
      allUserIds.add(m.user_id.trim());
    }
  }

  const emailByUserId = new Map<string, string | null>();
  const failedUserIds = new Set<string>();
  const getUserById = (
    supabase as unknown as {
      auth?: {
        admin?: {
          getUserById?: (
            id: string
          ) => Promise<{ data?: { user?: { email?: string | null } | null }; error?: { message?: string } | null }>;
        };
      };
    }
  ).auth?.admin?.getUserById;

  if (typeof getUserById === "function") {
    for (const uid of allUserIds) {
      try {
        const res = await getUserById.call(supabase.auth.admin, uid);
        if (res?.error) {
          failedUserIds.add(uid);
        } else {
          emailByUserId.set(uid, normalizeSelfBuyEmail(res?.data?.user?.email));
        }
      } catch {
        failedUserIds.add(uid);
      }
    }
  }

  for (const sid of activeStoreIds) {
    const userIds = userIdsByStore.get(sid);
    if (!userIds) continue;
    let lookupFailed = false;
    const emails = new Set<string>();
    for (const uid of userIds) {
      if (failedUserIds.has(uid)) {
        lookupFailed = true;
        break;
      }
      const em = emailByUserId.get(uid);
      if (em) emails.add(em);
    }
    if (lookupFailed) continue;
    const rows = rowsByStore.get(sid) ?? [];
    const qualifying = rows.filter((row) => !isSelfBoughtStallOrder(row, { userIds, emails })).length;
    counts.set(sid, qualifying);
  }
  return counts;
}

export {
  addDays,
  aggregateCheckoutQuantities,
  stockKey,
  computeStallReleaseAt,
  deriveOrderBuyerToken,
  DIGITAL_HOLD_DAYS,
  EU_WITHDRAWAL_WINDOW_DAYS,
  generateBuyerAccessToken,
  hashBuyerAccessToken,
  isEuWithdrawalEligible,
  isStallBlocked,
  isStorePayoutsFrozen,
  parseMaxDeliveryDays,
  STALL_DIGITAL_BUCKET,
  validateStallDigitalFilePath,
  verifyBuyerAccessTokenHash,
} from "./moneyRules";

/**
 * Persist a hashed buyer order token into the service-role-only `stall_order_tokens` table.
 */
export async function storeOrderBuyerToken(
  admin: SupabaseClient,
  orderId: string,
  rawToken: string
): Promise<boolean> {
  const tokenHash = hashBuyerAccessToken(rawToken);
  const { error } = await admin
    .from("stall_order_tokens")
    .upsert({ order_id: orderId, token_hash: tokenHash }, { onConflict: "order_id" });
  return !error;
}

/**
 * Constant-time verification of a buyer order link token against `stall_order_tokens`.
 */
export async function verifyOrderBuyerToken(
  admin: SupabaseClient,
  orderId: string,
  rawToken: string | null | undefined
): Promise<boolean> {
  if (!rawToken || rawToken.length < 10) return false;
  const { data } = await admin
    .from("stall_order_tokens")
    .select("token_hash")
    .eq("order_id", orderId)
    .maybeSingle();

  if (data?.token_hash) {
    return verifyBuyerAccessTokenHash(rawToken, data.token_hash);
  }
  return false;
}

/**
 * Re-derives the private buyer order token for an order and verifies its SHA-256 hash against
 * `stall_order_tokens`. Returns null for legacy random tokens or when no secret is configured.
 */
export async function getVerifiedDerivedOrderBuyerToken(
  admin: SupabaseClient,
  orderId: string
): Promise<string | null> {
  const candidate = deriveOrderBuyerToken(orderId);
  if (!candidate) return null;
  const ok = await verifyOrderBuyerToken(admin, orderId, candidate);
  return ok ? candidate : null;
}

export interface PayoutReleaseResult {
  ok: boolean;
  transferId?: string;
  skipped?: boolean;
  error?: string;
}

/**
 * Release a held stall order payout to the seller's Stripe Connect Express account.
 * Safe to call from buyer "All good", cron auto-release, or admin dispute resolution.
 */
export async function releaseStallOrderPayout(
  admin: SupabaseClient,
  orderId: string,
  options: { allowFromFrozen?: boolean } = {}
): Promise<PayoutReleaseResult> {
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, status, payment_status, refund_status, refunded_amount, currency, seller_payout_minor, payout_status, stripe_payment_intent_id, stripe_transfer_id, problem_reported_at, withdrawal_requested_at, issue_refunded_minor, issue_seller_deduction_minor"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error || !order) return { ok: false, error: "Order not found." };
  if (!order.is_stall_order) return { ok: false, error: "Not a stall order." };
  if (order.payout_status === "released" && order.stripe_transfer_id) {
    return { ok: true, transferId: order.stripe_transfer_id, skipped: true };
  }

  // Must-Fix 3: require payment_status = 'paid' with no refund.
  if (order.payment_status !== "paid") {
    return { ok: false, error: "Order is not paid." };
  }
  if (
    order.status === "refunded" ||
    order.refund_status === "refunded" ||
    // Part refunds made through a refund request are already taken off the payout. Any other refund needs a person.
    Math.round(Number(order.refunded_amount || 0) * 100) > Number(order.issue_refunded_minor || 0) ||
    (order.refund_status === "partial" && !order.issue_refunded_minor)
  ) {
    return { ok: false, error: "Refunded orders cannot be paid out." };
  }

  const allowedStatuses = options.allowFromFrozen ? ["held", "frozen"] : ["held"];
  if (!order.payout_status || !allowedStatuses.includes(order.payout_status)) {
    return { ok: false, error: `Order payout cannot be released from status '${order.payout_status}'.` };
  }
  if (!options.allowFromFrozen && (order.problem_reported_at || order.withdrawal_requested_at)) {
    return { ok: false, error: "Order has an open problem or withdrawal request." };
  }
  if (await blockingIssue(admin, order.id)) {
    return { ok: false, error: "Order has an open refund request. Settle it first." };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, stripe_account_id, stripe_payouts_enabled, payouts_frozen")
    .eq("id", order.store_id)
    .maybeSingle();

  if (!store?.stripe_account_id) {
    return { ok: false, error: "Seller has not connected a Stripe Express account." };
  }
  if (isStorePayoutsFrozen(store as { payouts_frozen?: boolean | null })) {
    return { ok: false, error: "Payouts are currently frozen for this stall." };
  }

  const deductionMinor = Math.max(0, Number(order.issue_seller_deduction_minor || 0));
  const amountMinor = Math.max(0, Math.round(Number(order.seller_payout_minor || 0)) - deductionMinor);
  if (amountMinor <= 0) {
    return { ok: false, error: "Seller payout amount is zero." };
  }

  // Must-Fix 4: PaymentIntent lookup MUST succeed; never transfer from platform balance.
  if (!order.stripe_payment_intent_id) {
    return { ok: false, error: "Order has no Stripe PaymentIntent to source the transfer from." };
  }

  let sourceTransaction: string;
  try {
    const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
    const chargeId =
      typeof pi.latest_charge === "string"
        ? pi.latest_charge
        : pi.latest_charge && typeof pi.latest_charge === "object"
        ? pi.latest_charge.id
        : null;
    if (!chargeId) {
      return { ok: false, error: "Stripe PaymentIntent has no settled charge yet." };
    }
    sourceTransaction = chargeId;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PaymentIntent lookup failed";
    return { ok: false, error: `Could not verify source charge: ${msg}` };
  }

  // Stripe replays a refused transfer for 24 hours under the same key, so do not try one while the
  // account cannot take it: the next run after setup is finished then pays straight away.
  const account = await stripe.accounts?.retrieve(store.stripe_account_id).catch(() => null);
  const capabilities = account?.capabilities;
  if (capabilities && ![capabilities.transfers, capabilities.legacy_payments].includes("active")) {
    return { ok: false, error: "Seller has not finished Stripe setup." };
  }

  // Must-Fix 4: Claim atomically (held/frozen -> releasing) and check affected row count.
  const priorStatus = order.payout_status;
  let claim = admin
    .from("orders")
    .update({
      payout_status: "releasing",
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .eq("payout_status", priorStatus)
    .eq("payment_status", "paid");
  // A refund approved since we read the order would change the amount.
  if (order.issue_seller_deduction_minor != null) {
    claim = claim.eq("issue_seller_deduction_minor", order.issue_seller_deduction_minor);
  }
  const { data: claimed, error: claimErr } = await claim.select("id").maybeSingle();

  if (claimErr || !claimed) {
    return { ok: false, skipped: true, error: "Payout was already claimed by another request." };
  }

  const currency = normalizeStallCurrency(order.currency).toLowerCase();
  const transferGroup = order.id;

  try {
    // Check if a transfer already exists for this transfer_group before creating a new one.
    const existingList = await stripe.transfers.list({ transfer_group: transferGroup, limit: 1 });
    let transferId = existingList.data[0]?.id;

    if (!transferId) {
      const transfer = await stripe.transfers.create(
        {
          amount: amountMinor,
          currency,
          destination: store.stripe_account_id,
          transfer_group: transferGroup,
          source_transaction: sourceTransaction,
          metadata: {
            order_id: order.id,
            store_id: order.store_id,
            platform: "PixeoCommerce Stalls",
          },
        },
        { idempotencyKey: deductionMinor > 0 ? `${order.id}payout-${deductionMinor}` : `${order.id}payout` }
      );
      transferId = transfer.id;
    }

    const releasedAt = new Date().toISOString();
    await admin
      .from("orders")
      .update({
        payout_status: "released",
        payout_released_at: releasedAt,
        stripe_transfer_id: transferId,
        updated_at: releasedAt,
      })
      .eq("id", order.id)
      .eq("payout_status", "releasing");

    await sendStallPayoutReleasedEmail(admin, {
      orderId: order.id,
      storeId: order.store_id,
      amountMinor,
      currency: String(order.currency || "GBP"),
      transferId,
    });

    return { ok: true, transferId };
  } catch (err) {
    // Roll back claim to prior status on any Stripe error so it can be retried cleanly.
    await admin
      .from("orders")
      .update({
        payout_status: priorStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id)
      .eq("payout_status", "releasing");

    const msg = err instanceof Error ? err.message : "Stripe transfer failed";
    return { ok: false, error: msg };
  }
}

/** After a part refund some of the transfer may be back already, so only the rest can be reversed. */
export async function unreversedAmount(order: {
  stripe_transfer_id: string | null;
  issue_seller_deduction_minor?: number | null;
}): Promise<{ amount?: number }> {
  if (!order.stripe_transfer_id || !order.issue_seller_deduction_minor) return {};
  const transfer = await stripe.transfers.retrieve(order.stripe_transfer_id);
  return { amount: transfer.amount - transfer.amount_reversed };
}

export interface StallRefundResult {
  ok: boolean;
  refundId?: string;
  transferReversalId?: string | null;
  error?: string;
}

/**
 * Full refund of a stall order from held funds — ALWAYS refunds 100% including
 * 100% of the Buyer Protection fee on upheld claims and seller cancellations.
 * If the payout was already transferred, the seller's part comes back first. When it cannot, nothing is refunded and
 * the order goes to the PixeoCommerce list. Only there can someone choose `coverSellerPart`: refund anyway, at our cost.
 */
export async function refundStallOrder(
  admin: SupabaseClient,
  orderId: string,
  reason: string,
  { coverSellerPart = false }: { coverSellerPart?: boolean } = {}
): Promise<StallRefundResult> {
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, total, payout_status, stripe_payment_intent_id, stripe_transfer_id, stripe_transfer_reversal_id, issue_seller_deduction_minor, lost_dispute_id"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error || !order) return { ok: false, error: "Order not found." };
  if (!order.is_stall_order) return { ok: false, error: "Not a stall order." };
  if (order.payout_status === "refunded") {
    return { ok: true, transferReversalId: order.stripe_transfer_reversal_id ?? null };
  }
  // The bank already gave the buyer this money, so refunding would pay it twice.
  if (order.lost_dispute_id) {
    return { ok: false, error: "The buyer's bank took this payment back, so it cannot be refunded again." };
  }
  if ((await blockingIssue(admin, order.id)) === "approved") {
    return { ok: false, error: "A refund on this order is already being sent. Try again in a few minutes." };
  }

  try {
    if (await hasOpenDispute(admin, order)) {
      return { ok: false, error: "The buyer's bank is disputing this payment, so it cannot be refunded here." };
    }
  } catch (err) {
    console.error("[stall-refund] Dispute check failed:", err);
    return { ok: false, error: "We could not check this payment with Stripe, so nothing was refunded. Please try again." };
  }

  let transferReversalId: string | null = order.stripe_transfer_reversal_id ?? null;
  if (order.stripe_transfer_id && !transferReversalId) {
    try {
      const transfer = await stripe.transfers.retrieve(order.stripe_transfer_id);
      // Nothing left means an earlier try, or part refunds, already took it all back.
      const amount = transfer.amount - transfer.amount_reversed;
      if (amount > 0) {
        const reversal = await stripe.transfers.createReversal(
          order.stripe_transfer_id,
          { amount, metadata: { order_id: order.id, reason: reason.slice(0, 200) } },
          { idempotencyKey: `stall_reversal_${order.id}_${transfer.amount_reversed}` }
        );
        transferReversalId = reversal.id;
        // Saved now, so the record is right even if the refund below fails.
        await admin.from("orders").update({ stripe_transfer_reversal_id: transferReversalId }).eq("id", order.id);
      }
    } catch (err) {
      console.error("[stall-refund] Transfer reversal failed:", err);
      // A lost connection may have worked, so only a clear no from Stripe can be covered.
      const refused = (err as { type?: unknown })?.type === "StripeInvalidRequestError";
      if (!(coverSellerPart && refused)) {
        if (order.payout_status === "released") {
          const why = err instanceof Error ? err.message : "Stripe error";
          await admin
            .from("orders")
            .update({ problem_reason: `${NOT_RECOVERED}: ${why}`.slice(0, 500), updated_at: new Date().toISOString() })
            .eq("id", order.id);
        }
        return {
          ok: false,
          error:
            "The seller's payout could not be taken back, so nothing has been refunded yet. PixeoCommerce will look at this order.",
        };
      }
    }
  }

  let refundId: string | undefined;
  if (order.stripe_payment_intent_id) {
    const refund = await stripe.refunds.create(
      {
        payment_intent: order.stripe_payment_intent_id,
        reason: "requested_by_customer",
        metadata: {
          order_id: order.id,
          includes_buyer_protection_100pct: "true",
          reason: reason.slice(0, 200),
        },
      },
      { idempotencyKey: `stall_refund_${order.id}` }
    );
    refundId = refund.id;
  }

  const now = new Date().toISOString();
  await admin
    .from("orders")
    .update({
      status: "refunded",
      payment_status: "refunded",
      refund_status: "refunded",
      refunded_amount: order.total,
      refunded_at: now,
      cancelled_at: now,
      cancel_reason: reason.slice(0, 400),
      payout_status: "refunded",
      stripe_transfer_reversal_id: transferReversalId,
      updated_at: now,
    })
    .eq("id", order.id);

  await restoreStallOrderStock(admin, order.id);

  return { ok: true, refundId, transferReversalId };
}

export interface StallStockRestoreResult {
  ok: boolean;
  restocked: number;
  skipped?: boolean;
  failedKeys?: string[];
}

interface StallOrderStockLine {
  product_id?: string;
  variant_id?: string;
  quantity?: number;
  stock_decremented?: boolean;
  stock_restored_at?: string;
  [key: string]: unknown;
}

const UNPOSTED_FULFILLMENT_STATUSES = new Set(["", "unfulfilled", "pending"]);

export function isStallOrderPosted(order: {
  fulfillment_status?: string | null;
  fulfilled_at?: string | null;
  delivered_at?: string | null;
}): boolean {
  if (order.fulfilled_at || order.delivered_at) return true;
  const fs = (order.fulfillment_status ?? "").trim().toLowerCase();
  return !UNPOSTED_FULFILLMENT_STATUSES.has(fs);
}

/**
 * Atomically restores product/variant stock for a fully refunded stall order
 * ONLY when the order has not been posted/shipped or delivered yet.
 * Posted/delivered orders are skipped so sellers add returned items back by hand.
 * Only lines with `stock_decremented === true` are restored, flipped to
 * `stock_decremented: false` (+ `stock_restored_at` inside `orders.products` JSONB)
 * via an optimistic CAS on `orders.updated_at` before calling the increment RPCs.
 * This guarantees a seller refund followed by (or racing with) the `charge.refunded`
 * webhook can never restock twice. Partial refunds must NOT call this.
 */
export async function restoreStallOrderStock(
  admin: SupabaseClient,
  orderId: string
): Promise<StallStockRestoreResult> {
  const MAX_ATTEMPTS = 3;
  let claimedLines: StallOrderStockLine[] | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { data: order, error: loadErr } = await admin
      .from("orders")
      .select("id, products, updated_at, fulfillment_status, fulfilled_at, delivered_at")
      .eq("id", orderId)
      .eq("is_stall_order", true)
      .maybeSingle();

    if (loadErr || !order) {
      if (loadErr) console.error(`[stall-restock] Failed to load order ${orderId}:`, loadErr.message);
      return { ok: false, restocked: 0 };
    }

    if (
      isStallOrderPosted(
        order as {
          fulfillment_status?: string | null;
          fulfilled_at?: string | null;
          delivered_at?: string | null;
        }
      )
    ) {
      return { ok: true, restocked: 0, skipped: true };
    }

    const items = Array.isArray(order.products) ? (order.products as StallOrderStockLine[]) : [];
    const toRestore = items.filter(
      (item) => Boolean(item?.product_id) && item.stock_decremented === true
    );
    if (toRestore.length === 0) {
      return { ok: true, restocked: 0, skipped: true };
    }

    const now = new Date().toISOString();
    const flipped = items.map((item) =>
      item?.product_id && item.stock_decremented === true
        ? { ...item, stock_decremented: false, stock_restored_at: now }
        : item
    );

    const { data: claimed, error: claimErr } = await admin
      .from("orders")
      .update({
        products: flipped,
        updated_at: now,
      })
      .eq("id", orderId)
      .eq("updated_at", order.updated_at)
      .select("id")
      .maybeSingle();

    if (claimErr) {
      console.error(`[stall-restock] Claim failed for order ${orderId}:`, claimErr.message);
      return { ok: false, restocked: 0 };
    }

    if (claimed) {
      claimedLines = toRestore;
      break;
    }
  }

  if (!claimedLines) {
    console.warn(`[stall-restock] Could not claim order ${orderId} after ${MAX_ATTEMPTS} attempts`);
    return { ok: false, restocked: 0 };
  }

  const quantities = aggregateCheckoutQuantities(
    claimedLines.map((item) => ({
      productId: item.product_id!,
      variantId: item.variant_id,
      quantity: Number(item.quantity || 1),
    }))
  );

  let restocked = 0;
  const failedKeySet = new Set<string>();

  for (const [key, qty] of quantities.entries()) {
    const [productId, variantId] = key.split("|");
    const fn = variantId ? "increment_variant_stock_atomic" : "increment_product_stock_atomic";
    const { data: ok, error: rpcErr } = await admin.rpc(fn, {
      p_product_id: productId,
      ...(variantId ? { p_variant_id: variantId } : {}),
      p_qty: qty,
    });
    if (rpcErr || ok !== true) {
      console.error(
        `[stall-restock] ${fn} failed for order ${orderId} ${variantId ?? productId} (+${qty}):`,
        rpcErr?.message ?? "returned false"
      );
      failedKeySet.add(key);
    } else {
      restocked += qty;
    }
  }

  if (failedKeySet.size > 0) {
    const { data: latest } = await admin
      .from("orders")
      .select("id, products")
      .eq("id", orderId)
      .maybeSingle();
    if (latest && Array.isArray(latest.products)) {
      const reverted = (latest.products as StallOrderStockLine[]).map((item) => {
        if (!item?.product_id) return item;
        const k = stockKey(item.product_id, item.variant_id);
        if (!failedKeySet.has(k)) return item;
        const { stock_restored_at: _drop, ...rest } = item;
        void _drop;
        return { ...rest, stock_decremented: true };
      });
      await admin
        .from("orders")
        .update({ products: reverted, updated_at: new Date().toISOString() })
        .eq("id", orderId);
    }
    return { ok: false, restocked, failedKeys: [...failedKeySet] };
  }

  return { ok: true, restocked };
}
