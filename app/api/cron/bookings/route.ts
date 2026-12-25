import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { sweepPendingBookingWork } from "@/lib/bookings/payments";
import { isAuthorizedCronRequest } from "@/lib/stalls/cronRuns";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET /api/cron/bookings
 * Sweeps overdue pending_approval booking requests (freeing slots + queueing full deposit refunds)
 * and retries any pending/retryable booking refunds.
 * NOTE: Not yet added to vercel.json — schedule only on founder launch approval.
 */
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const result = await sweepPendingBookingWork(admin);
  return NextResponse.json({ ok: true, ...result });
}
