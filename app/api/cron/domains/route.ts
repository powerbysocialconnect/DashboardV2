import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkDomain } from "@/lib/domains/service";
import { processExpiredDomainGracePeriods } from "@/lib/domains/downgrade";
import { processBillingGraceAndLifecycle } from "@/lib/billing/lifecycleCron";
import { processDailyUsageAlerts } from "@/lib/billing/usage";
import { processStallGiftLifecycle } from "@/lib/stalls/giftLifecycle";
import { getDomainConfig } from "@/lib/vercel/domains";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = Date.now();
  const seventyTwoHoursAgo = new Date(now - 72 * 60 * 60 * 1000).toISOString();
  const twentyFourHoursAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  let checkedPending = 0;
  let expiredPending = 0;
  let checkedVerified = 0;
  let brokenVerified = 0;

  // 1. Check pending/verifying rows (< 72h) AND verified rows still waiting on SSL
  const { data: activePending } = await admin
    .from("store_domains")
    .select("id, store_id, domain, verification_status, ssl_status, created_at")
    .or("verification_status.in.(pending,verifying),and(verification_status.eq.verified,ssl_status.eq.pending)")
    .gte("created_at", seventyTwoHoursAgo)
    .limit(50);

  for (const row of activePending || []) {
    try {
      await checkDomain(row.id, "cron", { skipRateLimit: true });
      checkedPending++;
    } catch (err) {
      console.warn(`[cron/domains] check pending ${row.domain} failed:`, err);
    }
  }

  // 2. Expire pending/verifying rows >= 72h old
  const { data: stalePending } = await admin
    .from("store_domains")
    .select("id, store_id, domain")
    .in("verification_status", ["pending", "verifying"])
    .lt("created_at", seventyTwoHoursAgo)
    .limit(50);

  for (const row of stalePending || []) {
    await admin
      .from("store_domains")
      .update({
        verification_status: "failed",
        last_error: "DNS verification timed out after 72 hours.",
        last_checked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    await admin.from("project_notes").insert({
      store_id: row.store_id,
      sender_role: "admin",
      message: `[domain] DNS verification for ${row.domain} did not complete within 72 hours. Check your DNS records against the steps in your Domain settings (/dashboard/domain), then try again.`,
      is_read: false,
      is_urgent: false,
    });
    expiredPending++;
  }

  // 3. Re-check verified rows once every 24h (keep serving, alert on DNS drift)
  const { data: verifiedRows } = await admin
    .from("store_domains")
    .select("id, store_id, domain, last_checked_at")
    .eq("verification_status", "verified")
    .or(`last_checked_at.is.null,last_checked_at.lt.${twentyFourHoursAgo}`)
    .limit(50);

  for (const row of verifiedRows || []) {
    checkedVerified++;
    try {
      const cfg = await getDomainConfig(row.domain);
      if (cfg.misconfigured) {
        brokenVerified++;
        await admin
          .from("store_domains")
          .update({
            last_error: "DNS records appear misconfigured during daily check.",
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);

        await admin.from("project_notes").insert({
          store_id: row.store_id,
          sender_role: "admin",
          message: `[domain] Alert: verified domain ${row.domain} reported DNS misconfiguration during daily check (still serving).`,
          is_read: false,
          is_urgent: true,
        });
      } else {
        await admin
          .from("store_domains")
          .update({
            last_error: null,
            last_checked_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id);
      }
    } catch (err: any) {
      await admin
        .from("store_domains")
        .update({
          last_error: err?.message || "Daily DNS check failed.",
          last_checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    }
  }

  const downgradeResult = await processExpiredDomainGracePeriods();
  const billingLifecycle = await processBillingGraceAndLifecycle();
  const usageAlerts = await processDailyUsageAlerts(admin);
  const stallGifts = await processStallGiftLifecycle(admin);

  return NextResponse.json({
    ok: true,
    checkedPending,
    expiredPending,
    checkedVerified,
    brokenVerified,
    downgradedRemoved: downgradeResult.removedCount,
    billingLifecycle,
    usageAlerts,
    stallGifts,
  });
}
