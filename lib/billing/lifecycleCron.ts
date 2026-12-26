import { createAdminClient } from "@/lib/supabase/server";
import { stripe } from "@/lib/stripe";
import { BillingStopError, stopSiteSubscription } from "@/lib/billing/closeSiteSubscription";
import { stopBookingsAddon, sweepBookingsAddons } from "@/lib/billing/bookingsAddon";
import { clearHostResolutionCache } from "@/lib/stores/hostname";

export interface BillingLifecycleCronResult {
  suspendedPastDue: number;
  suspendedCanceled: number;
  trashedAfterGrace: number;
  /** Bookings add-ons whose renewal was stopped or turned back on because the website changed. */
  bookingsAddons: { stopped: number; resumed: number; failed: number };
}

async function recordCronTransition(
  admin: ReturnType<typeof createAdminClient>,
  opts: {
    storeId: string;
    actorId: string | null;
    action: string;
    reason: string;
    metadata: Record<string, unknown>;
    ownerMessage: string;
  }
) {
  const tasks: Promise<void>[] = [];

  if (opts.actorId) {
    tasks.push(
      (async () => {
        const { error } = await admin.from("admin_audit_logs").insert({
          actor_id: opts.actorId,
          site_id: opts.storeId,
          action: opts.action,
          reason: opts.reason,
          metadata: opts.metadata,
          outcome: "success",
        });
        if (error) {
          console.error(`[lifecycleCron] admin_audit_logs insert failed (${opts.action}):`, error);
        }
      })()
    );
  } else {
    tasks.push(
      (async () => {
        const { error } = await admin.from("store_admin_actions").insert({
          store_id: opts.storeId,
          admin_user_id: null,
          action_type: opts.action,
          action_details: { reason: opts.reason, ...opts.metadata },
        });
        if (error) {
          console.error(`[lifecycleCron] store_admin_actions insert failed (${opts.action}):`, error);
        }
      })()
    );
  }

  tasks.push(
    (async () => {
      const { error } = await admin.from("project_notes").insert({
        store_id: opts.storeId,
        sender_role: "admin",
        sender_id: opts.actorId,
        message: opts.ownerMessage,
        is_read: false,
        is_urgent: true,
      });
      if (error) {
        console.error(`[lifecycleCron] project_notes insert failed (${opts.action}):`, error);
      }
    })()
  );

  await Promise.all(tasks);
}

/**
 * Daily cron fallback for B6 billing lifecycle transitions:
 * 1. past_due with expired grace_ends_at -> billing_status = 'suspended'
 * 2. canceled with expired period (grace_ends_at <= now) -> billing_status = 'suspended'
 * 3. suspended for >= 30 days (non-admin-disabled) -> public_status = 'trashed' (D3, no auto-purge per D4)
 * 4. the Bookings add-on stops renewing on a website without a live plan, and starts again when the plan is back
 */
export async function processBillingGraceAndLifecycle(): Promise<BillingLifecycleCronResult> {
  const admin = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const thirtyDaysAgoIso = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysLaterIso = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data: systemAdmin } = await admin
    .from("profiles")
    .select("id")
    .eq("is_admin", true)
    .limit(1)
    .maybeSingle();
  const actorId: string | null = systemAdmin?.id ?? null;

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

    if (error) {
      console.error("[lifecycleCron] suspend past_due failed:", store.id, error);
      continue;
    }
    suspendedPastDue++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await recordCronTransition(admin, {
      storeId: store.id,
      actorId,
      action: "billing_grace_expired_suspend",
      reason: "past_due_grace_expired",
      metadata: { suspended_at: nowIso },
      ownerMessage:
        "[billing] Your 7-day payment grace period has ended and your store is now offline. Update your payment method in Billing (/dashboard/billing) to restore it immediately.",
    });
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

    if (error) {
      console.error("[lifecycleCron] suspend canceled failed:", store.id, error);
      continue;
    }
    suspendedCanceled++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await recordCronTransition(admin, {
      storeId: store.id,
      actorId,
      action: "billing_canceled_period_ended_suspend",
      reason: "canceled_period_ended",
      metadata: { suspended_at: nowIso },
      ownerMessage:
        "[billing] Your canceled subscription period has ended and your store is now offline. Renew in Billing (/dashboard/billing) to restore it.",
    });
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

    // A site in the Trash must not keep charging. When Stripe does not answer, tomorrow's run tries again.
    try {
      await stopBookingsAddon(admin, stripe, store.id, "trash");
      await stopSiteSubscription(admin, stripe, store.id, "trash");
    } catch (error) {
      if (!(error instanceof BillingStopError)) throw error;
      console.error("[lifecycleCron] subscription not stopped, site left as it is:", store.id);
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

    if (error) {
      console.error("[lifecycleCron] trash 30d suspended failed:", store.id, error);
      continue;
    }
    trashedAfterGrace++;
    if (store.subdomain) clearHostResolutionCache(store.subdomain);

    await recordCronTransition(admin, {
      storeId: store.id,
      actorId,
      action: "billing_suspended_30d_trash",
      reason: "suspended_30d_trash",
      metadata: { trashed_at: nowIso, purge_after: thirtyDaysLaterIso },
      ownerMessage:
        "[billing] After 30 days offline, your store has been moved to Trash. Export your data or renew billing within 30 days to restore it.",
    });
  }

  const bookingsAddons = await sweepBookingsAddons(admin, stripe);

  return { suspendedPastDue, suspendedCanceled, trashedAfterGrace, bookingsAddons };
}
