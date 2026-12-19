import type { SupabaseClient } from "@supabase/supabase-js";
import { sendResendEmail } from "@/lib/email/resend";
import { STALL_PLAN_LIMITS } from "@/lib/stalls/plans";

export interface StallGiftLifecycleResult {
  warnedCount: number;
  expiredCount: number;
  hiddenItemsCount: number;
}

/**
 * Processes Stall admin-gift lifecycle:
 * 1. Sends a warning email 7 days before gifted_until expires (once per gift).
 * 2. On expiry (gifted_until <= now()), drops the stall to Basic, hides items over 10
 *    (never deletes them), unpins items, and records an audit log entry.
 */
export async function processStallGiftLifecycle(
  admin: SupabaseClient
): Promise<StallGiftLifecycleResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const sevenDaysFromNowIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  let warnedCount = 0;
  let expiredCount = 0;
  let hiddenItemsCount = 0;

  // 1. 7-day expiry warning emails
  const { data: soonExpiring } = await admin
    .from("stores")
    .select("id, name, owner_id, current_plan_name, gifted_until")
    .eq("lane", "stall")
    .eq("plan_source", "admin_gift")
    .not("gifted_until", "is", null)
    .is("gift_expiry_warned_at", null)
    .gt("gifted_until", nowIso)
    .lte("gifted_until", sevenDaysFromNowIso)
    .limit(50);

  for (const stall of soonExpiring ?? []) {
    const { data: owner } = await admin
      .from("profiles")
      .select("email, full_name")
      .eq("id", stall.owner_id)
      .maybeSingle();

    const ownerEmail = owner?.email?.trim();
    if (ownerEmail) {
      const endDate = new Date(String(stall.gifted_until)).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      await sendResendEmail({
        to: ownerEmail,
        subject: `Your free PixeoCommerce Stall plan ends on ${endDate}`,
        text: [
          `Hi${owner?.full_name ? ` ${owner.full_name}` : ""},`,
          "",
          `Your free ${stall.current_plan_name || "Stall"} plan for "${stall.name}" ends on ${endDate}.`,
          "",
          `When it ends, your stall will move back to Stall Basic (10 items). Any items over 10 will be hidden, not deleted, so nothing is lost.`,
          "",
          "If you want to keep your extra items and features live, you can upgrade anytime in your Stall dashboard.",
          "",
          "PixeoCommerce",
        ].join("\n"),
        idempotencyKey: `stall-gift-warn-${stall.id}-${String(stall.gifted_until).slice(0, 10)}`,
      });
    }

    await admin
      .from("stores")
      .update({ gift_expiry_warned_at: nowIso })
      .eq("id", stall.id);

    warnedCount++;
  }

  // 2. Expired gifts -> drop to Basic + hide extra items (don't delete)
  const { data: expiredStalls } = await admin
    .from("stores")
    .select("id, name, current_plan_name, gifted_until")
    .eq("lane", "stall")
    .eq("plan_source", "admin_gift")
    .not("gifted_until", "is", null)
    .lte("gifted_until", nowIso)
    .limit(50);

  const basicLimit = STALL_PLAN_LIMITS.basic.maxItems;

  for (const stall of expiredStalls ?? []) {
    const oldPlan = stall.current_plan_name;

    await admin
      .from("stores")
      .update({
        current_plan_name: "stall-basic",
        plan_source: "signup",
        gifted_until: null,
        gifted_by: null,
        gift_note: null,
        gift_expiry_warned_at: null,
      })
      .eq("id", stall.id);

    // Unpin all items (Basic allows 0 pins)
    await admin
      .from("products")
      .update({ pinned: false })
      .eq("store_id", stall.id)
      .eq("pinned", true);

    // Keep the newest 10 active items visible; hide any extra active items without deleting
    const { data: activeItems } = await admin
      .from("products")
      .select("id")
      .eq("store_id", stall.id)
      .eq("active", true)
      .order("created_at", { ascending: false });

    const excessIds = (activeItems ?? []).slice(basicLimit).map((p) => p.id);
    if (excessIds.length > 0) {
      await admin
        .from("products")
        .update({ active: false, status: "draft" })
        .in("id", excessIds);
      hiddenItemsCount += excessIds.length;
    }

    await admin.from("stall_admin_audit_log").insert({
      store_id: stall.id,
      admin_id: null,
      action: "gift_expired",
      old_plan: oldPlan,
      new_plan: "stall-basic",
      gifted_until: stall.gifted_until,
      reason: "Admin gift end date reached",
      metadata: { hidden_items_count: excessIds.length },
    });

    expiredCount++;
  }

  return { warnedCount, expiredCount, hiddenItemsCount };
}
