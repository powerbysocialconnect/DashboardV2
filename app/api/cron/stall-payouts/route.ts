import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { releaseStallOrderPayout } from "@/lib/stalls/money";

/**
 * GET /api/cron/stall-payouts
 * Releases held stall payouts whose release_at timestamp has passed with no reported problem or withdrawal.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: dueOrders, error } = await admin
    .from("orders")
    .select("id")
    .eq("is_stall_order", true)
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

  return NextResponse.json({
    checked: (dueOrders ?? []).length,
    releasedCount: released.length,
    released,
    failed,
  });
}
