import { createAdminClient } from "@/lib/supabase/server";
import { clearHostResolutionCache } from "@/lib/stores/hostname";

export interface BillingLifecycleCronResult {
  suspendedPastDue: number;
  suspendedCanceled: number;
  trashedAfterGrace: number;
}

/**
 * Daily cron fallback for B6 billing lifecycle transitions:
 * 1. past_due with expired grace_ends_at -> billing_status = 'suspended'
 * 2. canceled with expired period (grace_ends_at <= now) -> billing_status = 'suspended'
 * 3. suspended for >= 30 days (non-admin-disabled) -> public_status = 'trashed' (D3, no auto-purge per D4)
 */
export async function processBillingGraceAndLifecycle(): Promise<BillingLifecycleCronResult> {
  const admin = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const thirtyDaysAgoIso = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysLaterIso = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  let suspendedPastDue = 0;
  let suspendedCanceled = 0;
  let trashedAfterGrace = 0;

  // 1. past_due with expired grace_ends_at -> suspended
  const { data: expiredPastDue } = await admin
    .from("stores")
    .select("id, subdomain")
    .eq("billing_status", "past_due")
    .not("grace_ends_at", "is", null)
    .lte("grace_ends_at", nowIso)
    .limit(100);

  for (const store of expiredPastDue || []) {
    const { error } = await admin
      .from("stores")
      .update({
        billing_status: "suspended",
        suspended_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", store.id)
      .eq("billing_status", "past_due");

    if (error) continue;
    suspendedPastDue++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await Promise.allSettled([
      admin.from("admin_audit_logs").insert({
        action: "billing_grace_expired_suspend",
        target_type: "store",
        target_id: store.id,
        metadata: { reason: "past_due_grace_expired", suspended_at: nowIso },
      }),
      admin.from("project_notes").insert({
        store_id: store.id,
        sender_role: "admin",
        sender_name: "PixeoCommerce Billing",
        body: "[billing] Your 7-day payment grace period has ended and your store is now offline. Update your payment method in Billing (/dashboard/billing) to restore it immediately.",
        is_read: false,
        is_urgent: true,
      }),
    ]);
  }

  // 2. canceled with period ended (grace_ends_at <= now) -> suspended
  const { data: expiredCanceled } = await admin
    .from("stores")
    .select("id, subdomain")
    .eq("billing_status", "canceled")
    .not("grace_ends_at", "is", null)
    .lte("grace_ends_at", nowIso)
    .limit(100);

  for (const store of expiredCanceled || []) {
    const { error } = await admin
      .from("stores")
      .update({
        billing_status: "suspended",
        suspended_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", store.id)
      .eq("billing_status", "canceled");

    if (error) continue;
    suspendedCanceled++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await Promise.allSettled([
      admin.from("admin_audit_logs").insert({
        action: "billing_canceled_period_ended_suspend",
        target_type: "store",
        target_id: store.id,
        metadata: { reason: "canceled_period_ended", suspended_at: nowIso },
      }),
      admin.from("project_notes").insert({
        store_id: store.id,
        sender_role: "admin",
        sender_name: "PixeoCommerce Billing",
        body: "[billing] Your canceled subscription period has ended and your store is now offline. Renew in Billing (/dashboard/billing) to restore it.",
        is_read: false,
        is_urgent: true,
      }),
    ]);
  }

  // 3. D3: suspended for >= 30 days -> move to trash (30-day restore window; no auto-purge per D4)
  const { data: longSuspended } = await admin
    .from("stores")
    .select("id, subdomain, disabled_reason, public_status")
    .eq("billing_status", "suspended")
    .neq("public_status", "trashed")
    .not("suspended_at", "is", null)
    .lte("suspended_at", thirtyDaysAgoIso)
    .limit(100);

  for (const store of longSuspended || []) {
    if (store.disabled_reason && store.disabled_reason !== "unpaid") {
      continue;
    }

    const { error } = await admin
      .from("stores")
      .update({
        public_status: "trashed",
        trashed_at: nowIso,
        purge_after: thirtyDaysLaterIso,
        updated_at: nowIso,
      })
      .eq("id", store.id)
      .eq("billing_status", "suspended");

    if (error) continue;
    trashedAfterGrace++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await Promise.allSettled([
      admin.from("admin_audit_logs").insert({
        action: "billing_suspended_30d_trash",
        target_type: "store",
        target_id: store.id,
        metadata: { trashed_at: nowIso, purge_after: thirtyDaysLaterIso },
      }),
      admin.from("project_notes").insert({
        store_id: store.id,
        sender_role: "admin",
        sender_name: "PixeoCommerce Billing",
        body: "[billing] After 30 days offline, your store has been moved to Trash. Export your data or renew billing within 30 days to restore it.",
        is_read: false,
        is_urgent: true,
      }),
    ]);
  }

  return { suspendedPastDue, suspendedCanceled, trashedAfterGrace };
}
