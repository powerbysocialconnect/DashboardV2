import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { sweepBookingsAddons } from "@/lib/billing/bookingsAddon";
import { sweepPendingBookingWork } from "@/lib/bookings/payments";
import { isAuthorizedCronRequest } from "@/lib/stalls/cronRuns";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET /api/cron/bookings
 * Daily clean-up job:
 * 1. Sweeps bookings add-on subscriptions whose website plan ended or changed (isolated try/catch).
 * 2. Sweeps overdue pending_approval booking requests (freeing slots + queueing full deposit refunds),
 *    retries pending/retryable booking refunds, and sends/retries expiry notices.
 */
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const CRON_TOTAL_BUDGET_MS = 45_000;
  const ADDON_SWEEP_MAX_BUDGET_MS = 15_000;
  const startedAtMs = Date.now();
  const totalDeadlineMs = startedAtMs + CRON_TOTAL_BUDGET_MS;
  const addonDeadlineMs = Math.min(totalDeadlineMs, startedAtMs + ADDON_SWEEP_MAX_BUDGET_MS);

  const admin = createAdminClient();
  let bookingsAddons: { stopped: number; resumed: number; failed: number; timedOut?: boolean } | { error: string };
  try {
    bookingsAddons = await sweepBookingsAddons(admin, stripe, { deadlineMs: addonDeadlineMs });
  } catch (err) {
    console.error(
      "[cron/bookings] sweepBookingsAddons failed:",
      err instanceof Error ? err.message : String(err)
    );
    bookingsAddons = { error: "sweep_failed" };
  }

  const remainingBookingBudgetMs = Math.max(0, totalDeadlineMs - Date.now());
  const result = await sweepPendingBookingWork(admin, { sweepBudgetMs: remainingBookingBudgetMs });
  return NextResponse.json({ ok: true, bookingsAddons, ...result });
}
