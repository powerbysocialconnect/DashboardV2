import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { releaseStallOrderPayout } from "@/lib/stalls/money";
import { releaseReservedOffer } from "@/lib/stalls/offers";

const PENDING_ORDER_EXPIRY_HOURS = 24;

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
 * 2. Expires abandoned pending stall orders older than 24h and releases any reserved accepted offers.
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

  // 2. Expire abandoned pending stall orders (> 24h old) and release any reserved offers (Should-Fix g)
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

  return NextResponse.json({
    checked: (dueOrders ?? []).length,
    releasedCount: released.length,
    released,
    failed,
    expiredPendingCount: expiredPendingIds.length,
    expiredPendingIds,
  });
}
