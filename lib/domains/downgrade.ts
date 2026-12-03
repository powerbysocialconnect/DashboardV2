import { createAdminClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/billing/plans";
import { removeDomain } from "./service";

const GRACE_DAYS = 14;

/**
 * B8: When a store moves to a plan without `customDomain`, keep its custom domain
 * working during a 14-day grace period, notify the owner on day 0, and remove
 * expired domains in the daily/periodic cron.
 */
export async function handlePlanDowngradeDomainCheck(
  storeId: string,
  newPlanName: string
) {
  const plan = getPlan(newPlanName);
  if (plan.features.customDomain) {
    return { downgraded: false };
  }

  const admin = createAdminClient();
  const { data: activeDomains } = await admin
    .from("store_domains")
    .select("id, domain")
    .eq("store_id", storeId)
    .neq("verification_status", "removed");

  if (!activeDomains || activeDomains.length === 0) {
    return { downgraded: false };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, subdomain, grace_ends_at")
    .eq("id", storeId)
    .single();

  if (!store) return { downgraded: false };

  const graceEnd = store.grace_ends_at
    ? new Date(store.grace_ends_at)
    : new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000);

  if (!store.grace_ends_at) {
    await admin
      .from("stores")
      .update({ grace_ends_at: graceEnd.toISOString(), updated_at: new Date().toISOString() })
      .eq("id", storeId);

    await admin.from("project_notes").insert({
      store_id: storeId,
      sender_role: "admin",
      sender_name: "PixeoCommerce",
      body: `[domain] Your plan was changed to ${plan.displayName}, which does not include custom domains. Your custom domain will keep working for ${GRACE_DAYS} days (until ${graceEnd.toISOString().slice(0, 10)}) before switching back to ${store.subdomain}.pixeocommerce.com.`,
      is_read: false,
      is_urgent: false,
    });
  }

  return { downgraded: true, graceEndsAt: graceEnd.toISOString() };
}

export async function processExpiredDomainGracePeriods() {
  const admin = createAdminClient();
  const now = Date.now();
  const sevenDaysFromNow = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date(now).toISOString();

  // 1. Remove domains whose grace period has expired
  const { data: expiredStores } = await admin
    .from("stores")
    .select("id, subdomain, grace_ends_at")
    .not("grace_ends_at", "is", null)
    .lte("grace_ends_at", nowIso)
    .limit(25);

  let removedCount = 0;
  for (const store of expiredStores || []) {
    const { data: domains } = await admin
      .from("store_domains")
      .select("id")
      .eq("store_id", store.id)
      .neq("verification_status", "removed");

    for (const d of domains || []) {
      try {
        await removeDomain(d.id, "cron");
        removedCount++;
      } catch (err) {
        console.warn(`[downgrade] Failed removing domain ${d.id}:`, err);
      }
    }

    await admin
      .from("stores")
      .update({ grace_ends_at: null, updated_at: nowIso })
      .eq("id", store.id);
  }

  // 2. Send 7-day reminder when within 7 days of expiry (checked once via store_admin_actions)
  const { data: warningStores } = await admin
    .from("stores")
    .select("id, subdomain, grace_ends_at")
    .gt("grace_ends_at", nowIso)
    .lte("grace_ends_at", sevenDaysFromNow)
    .limit(25);

  for (const store of warningStores || []) {
    const { count } = await admin
      .from("store_admin_actions")
      .select("id", { count: "exact", head: true })
      .eq("store_id", store.id)
      .eq("action_type", "domain.downgrade_7d_warning");

    if ((count ?? 0) === 0) {
      await admin.from("project_notes").insert({
        store_id: store.id,
        sender_role: "admin",
        sender_name: "PixeoCommerce",
        body: `[domain] Reminder: your custom domain grace period ends on ${String(store.grace_ends_at).slice(0, 10)}. Upgrade to Starter (£10/mo) to keep your custom domain active.`,
        is_read: false,
        is_urgent: false,
      });

      await admin.from("store_admin_actions").insert({
        store_id: store.id,
        admin_user_id: null,
        action_type: "domain.downgrade_7d_warning",
        action_details: { grace_ends_at: store.grace_ends_at },
      });
    }
  }

  return { removedCount };
}
