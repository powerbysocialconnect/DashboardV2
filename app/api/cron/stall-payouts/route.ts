import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { refundStallOrder, releaseStallOrderPayout } from "@/lib/stalls/money";
import { isNoHoldStall, noHoldStallIds } from "@/lib/stalls/noHold";
import { releaseReservedOffer } from "@/lib/stalls/offers";
import { closeExpiredRejections, runIssueJobs } from "@/lib/issues/maintenance";
import { cronDeadline, drainQueue, isAuthorizedCronRequest, stockReconcileWindow } from "@/lib/stalls/cronRuns";
import {
  AUTO_REFUND_FAILED_PREFIX,
  hasPendingStockDecrement,
  reconcileStallOrderStock,
} from "@/lib/stalls/webhooks";

export const maxDuration = 60;

// Checkout sessions expire after 45 min (Stripe's checkout.session.expired releases the order and offer at
// once); this sweep only catches orders whose expiry event never arrived. Any order still pending after 2h
// is abandoned, however long ago the last run was.
const PENDING_ORDER_EXPIRY_HOURS = 2;
// The stock marker is written within seconds of payment, so a missing marker can only come from a crash
// right after it. The window (stockReconcileWindow) looks back 3 days and skips orders touched in the
// last 10 minutes, so a webhook still mid-way is never reconciled a second time.
const PAGE_SIZE = 50;
// A payout takes seconds. One still "releasing" after this long was cut off half way.
const STUCK_RELEASE_MINUTES = 60;

/**
 * GET /api/cron/stall-payouts (scheduled once a day in vercel.json)
 * 1. Releases held stall payouts whose release_at has passed with no reported problem or withdrawal.
 *    Stalls without a hold are due from the moment of payment, so this is where a refused payout is retried.
 * 2. Expires abandoned pending stall orders older than 2h and releases any reserved accepted offers.
 * 3. Retries the idempotent Stripe refund for orders frozen with 'auto-refund failed'.
 * 4. Reconciles recent paid+held stall orders whose stock_decremented marker was not written after a crash.
 * 5. Refund requests: closes finished "no" answers before step 1, then escalates late ones, finishes refunds
 *    that were cut off and deletes old evidence photos.
 * Each step drains its whole queue within the time limit, since there is only one run a day.
 */
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startMs = Date.now();
  const deadlineMs = cronDeadline(startMs, maxDuration);
  const admin = createAdminClient();
  const nowIso = new Date(startMs).toISOString();

  // A refund request problem must never stop the payouts.
  const issueJob = <T,>(work: Promise<T>) =>
    work.catch((err) => {
      console.error("[cron/stall-payouts] refund requests", err instanceof Error ? err.message : err);
      return null;
    });
  const closedIssues = await issueJob(closeExpiredRejections(admin, deadlineMs));

  // Stalls without a hold pay out inside the webhook, so a crash there could leave an order "releasing" for good.
  // Back to "held" is safe: the release looks for an existing transfer before it makes one.
  const { error: stuckError } = await admin
    .from("orders")
    .update({ payout_status: "held", updated_at: nowIso })
    .eq("is_stall_order", true)
    .eq("payout_status", "releasing")
    .in("store_id", noHoldStallIds())
    .lt("updated_at", new Date(startMs - STUCK_RELEASE_MINUTES * 60_000).toISOString());
  if (stuckError) console.error("[cron/stall-payouts] stuck payouts", stuckError.message);

  // 1. Auto-release due held payouts. A released order leaves the query; a failed one stays held.
  const released: string[] = [];
  const failed: Array<{ orderId: string; error: string }> = [];
  let releaseQueryError: string | null = null;
  const release = async (orderId: string): Promise<boolean> => {
    const res = await releaseStallOrderPayout(admin, orderId);
    if (res.ok) released.push(orderId);
    else failed.push({ orderId, error: res.error || "Unknown error" });
    return res.ok;
  };
  const releaseRun = await drainQueue<{ id: string; store_id: string; products: unknown }>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data, error } = await admin
        .from("orders")
        .select("id, store_id, products")
        .eq("is_stall_order", true)
        .eq("payment_status", "paid")
        .eq("payout_status", "held")
        .is("problem_reported_at", null)
        .is("withdrawal_requested_at", null)
        .lte("release_at", nowIso)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      if (error) {
        releaseQueryError = error.message;
        return [];
      }
      return (data ?? []) as Array<{ id: string; store_id: string; products: unknown }>;
    },
    handle: async (row) => {
      // Not paid out until its stock is taken (step 4): it may turn out to be sold out.
      if (isNoHoldStall(row.store_id) && hasPendingStockDecrement(row.products)) return false;
      return release(row.id);
    },
  });

  if (releaseQueryError && released.length === 0 && failed.length === 0) {
    return NextResponse.json({ error: releaseQueryError }, { status: 500 });
  }

  // 2. Expire abandoned pending stall orders (> 2h old) and release any reserved offers.
  const cutoffIso = new Date(startMs - PENDING_ORDER_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();
  const expiredPendingIds: string[] = [];
  const expireRun = await drainQueue<{ id: string; store_id: string; offer_id: string | null }>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data } = await admin
        .from("orders")
        .select("id, store_id, offer_id")
        .eq("is_stall_order", true)
        .eq("status", "pending")
        .eq("payment_status", "pending")
        .lte("created_at", cutoffIso)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      return (data ?? []) as Array<{ id: string; store_id: string; offer_id: string | null }>;
    },
    handle: async (row) => {
      const { data: updated, error } = await admin
        .from("orders")
        .update({
          status: "expired",
          payment_status: "failed",
          payout_status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .eq("status", "pending")
        .eq("payment_status", "pending")
        .select("id")
        .maybeSingle();
      if (error) return false;
      // No row back: the webhook changed it meanwhile, so it has left the queue either way.
      if (!updated) return true;
      expiredPendingIds.push(row.id);
      if (row.offer_id) {
        await releaseReservedOffer(admin, {
          offerId: row.offer_id,
          storeId: row.store_id,
          orderId: row.id,
        }).catch(() => {});
      }
      return true;
    },
  });

  // 3. Retry frozen auto-refund failures (safe: idempotency key stall_refund_<orderId>).
  const autoRefundRetriedIds: string[] = [];
  const autoRefundRetryFailed: Array<{ orderId: string; error: string }> = [];
  const refundRun = await drainQueue<{
    id: string;
    store_id: string;
    offer_id: string | null;
    problem_reason: string | null;
  }>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data } = await admin
        .from("orders")
        .select("id, store_id, offer_id, problem_reason")
        .eq("is_stall_order", true)
        .eq("payment_status", "paid")
        .eq("payout_status", "frozen")
        .ilike("problem_reason", `${AUTO_REFUND_FAILED_PREFIX}%`)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      return (data ?? []) as Array<{ id: string; store_id: string; offer_id: string | null; problem_reason: string | null }>;
    },
    handle: async (row) => {
      const reason =
        typeof row.problem_reason === "string"
          ? row.problem_reason.slice(AUTO_REFUND_FAILED_PREFIX.length).replace(/^:\s*/, "") ||
            "Automatic refund retry"
          : "Automatic refund retry";
      try {
        const res = await refundStallOrder(admin, row.id, reason);
        if (!res.ok) {
          autoRefundRetryFailed.push({ orderId: row.id, error: res.error || "Refund returned not ok" });
          return false;
        }
        autoRefundRetriedIds.push(row.id);
        if (row.offer_id) {
          await releaseReservedOffer(admin, {
            offerId: row.offer_id,
            storeId: row.store_id,
            orderId: row.id,
          }).catch(() => {});
        }
        return true;
      } catch (err) {
        autoRefundRetryFailed.push({
          orderId: row.id,
          error: err instanceof Error ? err.message : String(err),
        });
        return false;
      }
    },
  });

  // 4. Reconcile recent paid+held orders missing stock_decremented markers. Reconciled orders stay
  // paid+held (they stay in the query, so paging moves past them); an oversold one is refunded and leaves.
  const { createdAfterIso, updatedBeforeIso } = stockReconcileWindow(startMs);
  const stockReconciledIds: string[] = [];
  const stockRun = await drainQueue<{ id: string; store_id: string; offer_id: string | null; products: unknown }>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data } = await admin
        .from("orders")
        .select("id, store_id, offer_id, products")
        .eq("is_stall_order", true)
        .eq("payment_status", "paid")
        .eq("payout_status", "held")
        .gte("created_at", createdAfterIso)
        .lt("updated_at", updatedBeforeIso)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      return (data ?? []) as Array<{ id: string; store_id: string; offer_id: string | null; products: unknown }>;
    },
    handle: async (row) => {
      if (!hasPendingStockDecrement(row.products)) return false;
      const res = await reconcileStallOrderStock(
        admin,
        { id: row.id, store_id: row.store_id, products: row.products },
        row.offer_id ?? null
      );
      if (res.ok || res.oversold) stockReconciledIds.push(row.id);
      if (res.ok && isNoHoldStall(row.store_id)) return release(row.id);
      return Boolean(res.oversold);
    },
  });

  const issues = await issueJob(runIssueJobs(admin, deadlineMs));

  const timedOut = [releaseRun, expireRun, refundRun, stockRun, closedIssues, ...Object.values(issues ?? {})].some(
    (r) => r?.timedOut
  );
  if (timedOut) {
    console.warn("[cron/stall-payouts] stopped at the time limit; the rest runs tomorrow", {
      released: released.length,
      expired: expiredPendingIds.length,
    });
  }

  return NextResponse.json({
    checked: released.length + failed.length,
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
    refundRequests: { closed: closedIssues, ...issues },
    timedOut,
  });
}
