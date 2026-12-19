import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { processStallGiftLifecycle } from "@/lib/stalls/giftLifecycle";
import { cronDeadline, isAuthorizedCronRequest } from "@/lib/stalls/cronRuns";

export const maxDuration = 60;

/** GET /api/cron/stalls-gifts (scheduled once a day in vercel.json, after stall-payouts). */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const result = await processStallGiftLifecycle(admin, cronDeadline(Date.now(), maxDuration));
  return NextResponse.json({ ok: true, ...result });
}
