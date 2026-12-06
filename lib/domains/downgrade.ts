import { createAdminClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/billing/plans";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { removeDomain } from "./service";

const GRACE_DAYS = 14;

async function getActiveDomainGrace(storeId: string): Promise<{
  graceEndsAt: string;
  startedAt: string;
} | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("store_admin_actions")
    .select("action_type, action_details, created_at")
    .eq("store_id", storeId)
    .in("action_type", ["domain.downgrade_grace_started", "domain.downgrade_grace_cleared"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data || data.action_type !== "domain.downgrade_grace_started") {
    return null;
  }

  const graceEndsAt = data.action_details?.grace_ends_at;
  if (typeof graceEndsAt !== "string") return null;

  return { graceEndsAt, startedAt: data.created_at };
}

/**
 * B8: Tracks custom-domain downgrade grace periods in `store_admin_actions`
 * (without touching `stores.grace_ends_at`, which belongs to billing grace).
 * - If upgraded back to a plan allowing custom domains, clears any active grace state.
 * - If downgraded to a plan without custom domains and store has active domains,
 *   starts a 14-day grace period and sends a Day-0 Project Message.
 */
export async function handlePlanDowngradeDomainCheck(
  storeId: string,
  newPlanName: string,
  customDomainAllowedOverride?: boolean
): Promise<{ downgraded: boolean; cleared?: boolean; graceEndsAt?: string }> {
  const admin = createAdminClient();
  const plan = getPlan(newPlanName);
  const allowed = customDomainAllowedOverride ?? plan.features.customDomain;
  const existingGrace = await getActiveDomainGrace(storeId);

  if (allowed) {
    if (existingGrace) {
      await admin.from("store_admin_actions").insert({
        store_id: storeId,
        admin_user_id: null,
        action_type: "domain.downgrade_grace_cleared",
        action_details: { reason: "upgraded", plan: plan.name },
      });
    }
    return { downgraded: false, cleared: Boolean(existingGrace) };
  }

  const { data: activeDomains } = await admin
    .from("store_domains")
    .select("id, domain")
    .eq("store_id", storeId)
    .neq("verification_status", "removed");

  if (!activeDomains || activeDomains.length === 0) {
    return { downgraded: false, cleared: false };
  }

  if (existingGrace) {
    return { downgraded: true, graceEndsAt: existingGrace.graceEndsAt };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, subdomain")
    .eq("id", storeId)
    .single();

  if (!store) return { downgraded: false, cleared: false };

  const graceEnd = new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000);
  const graceEndsAt = graceEnd.toISOString();

  await admin.from("store_admin_actions").insert({
    store_id: storeId,
    admin_user_id: null,
    action_type: "domain.downgrade_grace_started",
    action_details: { grace_ends_at: graceEndsAt, plan: plan.name },
  });

  await admin.from("project_notes").insert({
    store_id: storeId,
    sender_role: "admin",
    sender_name: "PixeoCommerce",
    body: `[domain] Your plan was changed to ${plan.displayName}, which does not include custom domains. Your custom domain will keep working for ${GRACE_DAYS} days (until ${graceEndsAt.slice(0, 10)}) before switching back to ${store.subdomain}.pixeocommerce.com.`,
    is_read: false,
    is_urgent: false,
  });

  return { downgraded: true, graceEndsAt };
}

export async function processExpiredDomainGracePeriods() {
  const admin = createAdminClient();
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  // Inspect all stores that currently have non-removed custom domains (catches Stripe-driven downgrades/lapses too)
  const { data: domainRows } = await admin
    .from("store_domains")
    .select("id, store_id")
    .neq("verification_status", "removed");

  const storeIds: string[] = Array.from(
    new Set((domainRows || []).map((r: any) => String(r.store_id)).filter(Boolean))
  );
  let removedCount = 0;

  for (const storeId of storeIds) {
    const entitlements = await getStoreEntitlements(admin, storeId);
    const result = await handlePlanDowngradeDomainCheck(
      storeId,
      entitlements.planSlug,
      entitlements.customDomainAllowed
    );

    if (!result.downgraded || !result.graceEndsAt) continue;

    const graceEndMs = new Date(result.graceEndsAt).getTime();
    if (Number.isNaN(graceEndMs)) continue;

    if (graceEndMs <= now) {
      const storeDomains = (domainRows || []).filter((r: any) => r.store_id === storeId);
      let allRemoved = true;
      for (const d of storeDomains) {
        try {
          await removeDomain(d.id, "cron");
          removedCount++;
        } catch (err) {
          allRemoved = false;
          console.warn(`[downgrade] Failed removing domain ${d.id}:`, err);
        }
      }

      if (allRemoved) {
        await admin.from("store_admin_actions").insert({
          store_id: storeId,
          admin_user_id: null,
          action_type: "domain.downgrade_grace_cleared",
          action_details: { reason: "grace_expired", grace_ends_at: result.graceEndsAt },
        });
      }
    } else if (graceEndMs - now <= sevenDaysMs) {
      const activeGrace = await getActiveDomainGrace(storeId);
      const { count } = await admin
        .from("store_admin_actions")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId)
        .eq("action_type", "domain.downgrade_7d_warning")
        .gte("created_at", activeGrace?.startedAt || new Date(0).toISOString());

      if ((count ?? 0) === 0) {
        await admin.from("project_notes").insert({
          store_id: storeId,
          sender_role: "admin",
          sender_name: "PixeoCommerce",
          body: `[domain] Reminder: your custom domain grace period ends on ${result.graceEndsAt.slice(0, 10)}. Upgrade to Starter (GBP 10/mo) to keep your custom domain active.`,
          is_read: false,
          is_urgent: false,
        });

        await admin.from("store_admin_actions").insert({
          store_id: storeId,
          admin_user_id: null,
          action_type: "domain.downgrade_7d_warning",
          action_details: { grace_ends_at: result.graceEndsAt },
        });
      }
    }
  }

  return { removedCount };
}
