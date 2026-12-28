import type { SupabaseClient } from "@supabase/supabase-js";
import { renderGiftExpired, renderGiftExpiring } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import { STALL_PLAN_LIMITS } from "@/lib/stalls/plans";
import { isUnlimitedItemsStore } from "@/lib/billing/enforcement";
import { drainQueue } from "@/lib/stalls/cronRuns";

export interface StallGiftLifecycleResult {
  warnedCount: number;
  expiredCount: number;
  hiddenItemsCount: number;
  /** True when the run stopped at its time limit; the rest is picked up on the next daily run. */
  timedOut: boolean;
}

/**
 * Processes Stall admin-gift lifecycle:
 * 1. Sends a warning email 7 days before gifted_until expires (once per gift).
 * 2. On expiry (gifted_until <= now()), unpins items and hides items Basic does not allow
 *    (digital items, items with options/variants, items with sale prices, and items over 10)
 *    FIRST, then drops the stall to Basic with error checks so retries are safe.
 * Runs once a day, so each step drains its whole queue (stalls that fail stay for the next day).
 */
export async function processStallGiftLifecycle(
  admin: SupabaseClient,
  deadlineMs: number = Number.POSITIVE_INFINITY
): Promise<StallGiftLifecycleResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const sevenDaysFromNowIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  let warnedCount = 0;
  let expiredCount = 0;
  let hiddenItemsCount = 0;

  // 1. 7-day expiry warning emails
  type WarnRow = { id: string; name: string; owner_id: string; current_plan_name: string | null; gifted_until: string };
  const warnRun = await drainQueue<WarnRow>({
    pageSize: 50,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data } = await admin
        .from("stores")
        .select("id, name, owner_id, current_plan_name, gifted_until")
        .eq("lane", "stall")
        .eq("plan_source", "admin_gift")
        .not("gifted_until", "is", null)
        .is("gift_expiry_warned_at", null)
        .gt("gifted_until", nowIso)
        .lte("gifted_until", sevenDaysFromNowIso)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      return (data ?? []) as WarnRow[];
    },
    handle: async (stall) => {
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
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
        const rendered = renderGiftExpiring({
          stallName: stall.name,
          firstName: String(owner?.full_name || "").trim().split(/\s+/)[0] || null,
          planCode: stall.current_plan_name,
          endDate,
          upgradeUrl: `${appUrl}/dashboard/stall/plan`,
        });
        await sendResendEmail({
          to: ownerEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          idempotencyKey: `stall-gift-warn-${stall.id}-${String(stall.gifted_until).slice(0, 10)}`,
        });
      }

      const { error: warnMarkErr } = await admin
        .from("stores")
        .update({ gift_expiry_warned_at: nowIso })
        .eq("id", stall.id);

      if (warnMarkErr) return false;
      warnedCount++;
      return true;
    },
  });

  // 2. Expired gifts -> hide disallowed & excess items FIRST, then drop to Basic
  const basicLimit = STALL_PLAN_LIMITS.basic.maxItems;

  type ExpiredRow = { id: string; name: string; owner_id: string; current_plan_name: string | null; gifted_until: string };
  const expireRun = await drainQueue<ExpiredRow>({
    pageSize: 50,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data } = await admin
        .from("stores")
        .select("id, name, owner_id, current_plan_name, gifted_until")
        .eq("lane", "stall")
        .eq("plan_source", "admin_gift")
        .not("gifted_until", "is", null)
        .lte("gifted_until", nowIso)
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      return (data ?? []) as ExpiredRow[];
    },
    handle: async (stall) => {
      const oldPlan = stall.current_plan_name;

      // Untouched samples are not on the plan, so they stay and never take the place of an own item.
      // Step 2a: Unpin all items (Basic allows 0 pins)
      const { error: unpinErr } = await admin
        .from("products")
        .update({ pinned: false })
        .eq("store_id", stall.id)
        .eq("is_demo", false)
        .eq("pinned", true);

      if (unpinErr) {
        console.error("[giftLifecycle] unpin failed:", stall.id, unpinErr);
        return false;
      }

      // Step 2b: Load active items to find ones Basic does not allow (digital, sale price, options/variants) + excess over 10
      const { data: activeItems, error: itemsErr } = await admin
        .from("products")
        .select("id, item_type, compare_at_price, options, is_demo")
        .eq("store_id", stall.id)
        .eq("is_demo", false)
        .eq("active", true)
        .order("created_at", { ascending: false });

      if (itemsErr) {
        console.error("[giftLifecycle] load active items failed:", stall.id, itemsErr);
        return false;
      }

      const activeList = (activeItems ?? []) as Array<{
        id: string;
        item_type?: string | null;
        compare_at_price?: number | null;
        options?: unknown;
        is_demo?: boolean | null;
      }>;

      // Also check product_variants for options
      const activeIds = activeList.map((p) => p.id);
      const variantProductIds = new Set<string>();
      if (activeIds.length > 0) {
        const { data: variants } = await admin
          .from("product_variants")
          .select("product_id")
          .in("product_id", activeIds);
        for (const v of variants ?? []) {
          if (v.product_id) variantProductIds.add(String(v.product_id));
        }
      }

      const toHideIds = new Set<string>();
      const allowedRemainingIds: string[] = [];

      for (const item of activeList) {
        const isDigital = item.item_type === "digital";
        const hasSalePrice = item.compare_at_price != null && Number(item.compare_at_price) > 0;
        const hasOptions =
          variantProductIds.has(item.id) ||
          (Array.isArray(item.options) && item.options.length > 0);

        if (isDigital || hasSalePrice || hasOptions) {
          toHideIds.add(item.id);
        } else if (item.is_demo !== true) {
          // Sample products do not count towards the limit.
          allowedRemainingIds.push(item.id);
        }
      }

      // An admin-unlimited stall keeps every item that Basic otherwise allows.
      if (!(await isUnlimitedItemsStore(admin, stall.id))) {
        for (const id of allowedRemainingIds.slice(basicLimit)) {
          toHideIds.add(id);
        }
      }

      const hideList = Array.from(toHideIds);
      if (hideList.length > 0) {
        const { error: hideErr } = await admin
          .from("products")
          .update({ active: false, status: "draft" })
          .in("id", hideList);

        if (hideErr) {
          console.error("[giftLifecycle] hide items failed:", stall.id, hideErr);
          return false;
        }
      }

      // Step 2c: Only after items are safely hidden/unpinned, flip the stall to Basic. Only flip a gift
      // that is still an expired admin gift, so a gift renewed (or a plan bought) meanwhile is never overwritten.
      const { data: flipped, error: flipErr } = await admin
        .from("stores")
        .update({
          current_plan_name: "stall-basic",
          plan_source: "signup",
          gifted_until: null,
          gifted_by: null,
          gift_note: null,
          gift_expiry_warned_at: null,
        })
        .eq("id", stall.id)
        .eq("plan_source", "admin_gift")
        .lte("gifted_until", nowIso)
        .select("id");

      if (flipErr) {
        console.error("[giftLifecycle] flip to basic failed:", stall.id, flipErr);
        return false;
      }
      if (!flipped || flipped.length === 0) {
        // Renewed or changed since it was read: it has left the expiry query, so nothing more to do.
        return false;
      }

      hiddenItemsCount += hideList.length;

      await admin.from("stall_admin_audit_log").insert({
        store_id: stall.id,
        admin_id: null,
        action: "gift_expired",
        old_plan: oldPlan,
        new_plan: "stall-basic",
        gifted_until: stall.gifted_until,
        reason: "Admin gift end date reached",
        metadata: { hidden_items_count: hideList.length },
      });

      const { data: owner } = await admin
        .from("profiles")
        .select("email, full_name")
        .eq("id", stall.owner_id)
        .maybeSingle();
      const ownerEmail = owner?.email?.trim();
      if (ownerEmail) {
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
        const rendered = renderGiftExpired({
          stallName: stall.name,
          firstName: String(owner?.full_name || "").trim().split(/\s+/)[0] || null,
          previousPlanCode: oldPlan,
          hiddenItemsCount: hideList.length,
          upgradeUrl: `${appUrl}/dashboard/stall/plan`,
        });
        await sendResendEmail({
          to: ownerEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          idempotencyKey: `stall-gift-expired-${stall.id}-${String(stall.gifted_until).slice(0, 10)}`,
        }).catch((err) => console.error("[giftLifecycle] expired email failed:", stall.id, err));
      }

      expiredCount++;
      return true;
    },
  });

  return { warnedCount, expiredCount, hiddenItemsCount, timedOut: warnRun.timedOut || expireRun.timedOut };
}
