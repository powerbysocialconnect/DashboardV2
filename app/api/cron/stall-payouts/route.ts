import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { refundStallOrder, releaseStallOrderPayout } from "@/lib/stalls/money";
import { releaseReservedOffer } from "@/lib/stalls/offers";
import {
  AUTO_REFUND_FAILED_PREFIX,
  hasPendingStockDecrement,
  reconcileStallOrderStock,
} from "@/lib/stalls/webhooks";

// Checkout sessions expire after 45 min; sweep abandoned pending orders after 2h.
const PENDING_ORDER_EXPIRY_HOURS = 2;

function isAuthorizedCronRequest(authHeader: string | null, cronSecret: string | undefined): boolean {
  if (!cronSecret || !authHeader) return false;
  const expected = Buffer.from(`Bearer ${cronSecret}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * GET /api/cron/stall-payouts
 * 1. Releases held stall payouts whose release_at timestamp has passed with no reported problem or withdrawal.
 * 2. Expires abandoned pending stall orders older than 2h and releases any reserved accepted offers.
 * 3. Sweeps frozen orders with 'auto-refund failed' and retries their idempotent Stripe refund.
 * 4. Reconciles any paid+held stall orders whose stock_decremented marker was not written after a crash.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization");
  if (!isAuthorizedCronRequest(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Auto-release due held payouts
  const { data: dueOrders, error } = await admin
    .from("orders")
    .select("id")
    .eq("is_stall_order", true)
    .eq("payment_status", "paid")
    .eq("payout_status", "held")
    .is("problem_reported_at", null)
    .is("withdrawal_requested_at", null)
    .lte("release_at", nowIso)
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const released: string[] = [];
  const failed: Array<{ orderId: string; error: string }> = [];

  for (const row of dueOrders ?? []) {
    const res = await releaseStallOrderPayout(admin, row.id);
    if (res.ok) released.push(row.id);
    else failed.push({ orderId: row.id, error: res.error || "Unknown error" });
  }

  // 2. Expire abandoned pending stall orders (> 2h old) and release any reserved offers (Should-Fix g & Tidy b)
  const cutoffIso = new Date(now.getTime() - PENDING_ORDER_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();
  const { data: stalePending } = await admin
    .from("orders")
    .select("id, store_id, offer_id")
    .eq("is_stall_order", true)
    .eq("status", "pending")
    .eq("payment_status", "pending")
    .lte("created_at", cutoffIso)
    .limit(100);

  const expiredPendingIds: string[] = [];
  for (const row of stalePending ?? []) {
    const { data: updated } = await admin
      .from("orders")
      .update({
        status: "expired",
        payment_status: "failed",
        payout_status: "cancelled",
        updated_at: nowIso,
      })
      .eq("id", row.id)
      .eq("status", "pending")
      .eq("payment_status", "pending")
      .select("id")
      .maybeSingle();

    if (updated) {
      expiredPendingIds.push(row.id);
      if (row.offer_id) {
        await releaseReservedOffer(admin, {
          offerId: row.offer_id,
          storeId: row.store_id,
          orderId: row.id,
        }).catch(() => {});
      }
    }
  }

  // 3. Retry frozen auto-refund failures (Tidy a: safe via idempotency key stall_refund_<orderId>)
  const { data: failedAutoRefunds } = await admin
    .from("orders")
    .select("id, store_id, offer_id, problem_reason")
    .eq("is_stall_order", true)
    .eq("payment_status", "paid")
    .eq("payout_status", "frozen")
    .ilike("problem_reason", `${AUTO_REFUND_FAILED_PREFIX}%`)
    .limit(50);

  const autoRefundRetriedIds: string[] = [];
  const autoRefundRetryFailed: Array<{ orderId: string; error: string }> = [];
  for (const row of failedAutoRefunds ?? []) {
    const reason =
      typeof row.problem_reason === "string"
        ? row.problem_reason.slice(AUTO_REFUND_FAILED_PREFIX.length).replace(/^:\s*/, "") ||
          "Automatic refund retry"
        : "Automatic refund retry";
    try {
      const res = await refundStallOrder(admin, row.id, reason);
      if (res.ok) {
        autoRefundRetriedIds.push(row.id);
        if (row.offer_id) {
          await releaseReservedOffer(admin, {
            offerId: row.offer_id,
            storeId: row.store_id,
            orderId: row.id,
          }).catch(() => {});
        }
      } else {
        autoRefundRetryFailed.push({ orderId: row.id, error: res.error || "Refund returned not ok" });
      }
    } catch (err) {
      autoRefundRetryFailed.push({
        orderId: row.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 4. Reconcile any paid+held orders missing stock_decremented markers (Tidy d)
  const { data: recentPaidHeld } = await admin
    .from("orders")
    .select("id, store_id, offer_id, products")
    .eq("is_stall_order", true)
    .eq("payment_status", "paid")
    .eq("payout_status", "held")
    .order("created_at", { ascending: false })
    .limit(50);

  const stockReconciledIds: string[] = [];
  for (const row of recentPaidHeld ?? []) {
    if (!hasPendingStockDecrement(row.products)) continue;
    const res = await reconcileStallOrderStock(
      admin,
      { id: row.id, store_id: row.store_id, products: row.products },
      (row.offer_id as string | null) ?? null
    );
    if (res.ok || res.oversold) {
      stockReconciledIds.push(row.id);
    }
  }

  return NextResponse.json({
    checked: (dueOrders ?? []).length,
    releasedCount: released.length,
    released,
    failed,
    expiredPendingCount: expiredPendingIds.length,
    expiredPendingIds,
    autoRefundRetriedCount: autoRefundRetriedIds.length,
    autoRefundRetriedIds,
    autoRefundRetryFailed,
    stockReconciledCount: stockReconciledIds.length,
    stockReconciledIds,
  });
}
