import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import type { StallPlanTier } from "@/lib/stalls/plans";

const TIER_TO_SLUG: Record<StallPlanTier, "stall-basic" | "stall-plus" | "stall-pro"> = {
  basic: "stall-basic",
  plus: "stall-plus",
  pro: "stall-pro",
};

/**
 * POST /api/admin/stalls/[id]/plan-gift
 * Gives any stall Basic / Plus / Pro free (plan_source = 'admin_gift') with optional end date and note.
 * If the seller already has an active paid Stripe subscription, requires confirmCancelPaid=true
 * and cancels that subscription at period end.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const { user: adminUser } = await requireAdminUser();
    const admin = createAdminClient();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const tierRaw = typeof body.tier === "string" ? body.tier.trim().toLowerCase() : "";
    if (tierRaw !== "basic" && tierRaw !== "plus" && tierRaw !== "pro") {
      return NextResponse.json({ error: "Choose Basic, Plus, or Pro." }, { status: 400 });
    }
    const tier = tierRaw as StallPlanTier;
    const newPlan = TIER_TO_SLUG[tier];

    const giftedUntilRaw = typeof body.giftedUntil === "string" ? body.giftedUntil.trim() : "";
    let giftedUntilIso: string | null = null;
    if (giftedUntilRaw) {
      const parsedDate = new Date(giftedUntilRaw.length === 10 ? `${giftedUntilRaw}T23:59:59Z` : giftedUntilRaw);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid end date." }, { status: 400 });
      }
      giftedUntilIso = parsedDate.toISOString();
    }

    const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
    const confirmCancelPaid = body.confirmCancelPaid === true;

    const { data: store } = await admin
      .from("stores")
      .select("id, lane, owner_id, current_plan_name, plan_source, stripe_subscription_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.lane !== "stall") {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    // Check if the stall has an active paid Stripe subscription
    const stripeSubId =
      typeof store.stripe_subscription_id === "string" && store.stripe_subscription_id.trim()
        ? store.stripe_subscription_id.trim()
        : null;

    if (stripeSubId && store.plan_source === "stripe") {
      if (!confirmCancelPaid) {
        return NextResponse.json(
          {
            requiresConfirm: true,
            message:
              "This seller currently has an active paid Stripe subscription. Giving a free plan will cancel their subscription at period end. Continue?",
          },
          { status: 409 }
        );
      }

      if (process.env.STRIPE_SECRET_KEY) {
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
          apiVersion: "2025-02-24.acacia",
        });
        try {
          await stripe.subscriptions.update(stripeSubId, {
            cancel_at_period_end: true,
          });
        } catch (stripeErr) {
          console.warn("[admin/stalls/plan-gift] Could not cancel Stripe subscription:", stripeErr);
        }
      }
    }

    const oldPlan = store.current_plan_name;

    const { error: updateError } = await admin
      .from("stores")
      .update({
        current_plan_name: newPlan,
        plan_source: "admin_gift",
        gifted_until: giftedUntilIso,
        gifted_by: adminUser.id,
        gift_note: note || null,
        gift_expiry_warned_at: null,
      })
      .eq("id", storeId);

    if (updateError) {
      console.error("[admin/stalls/plan-gift POST]", updateError);
      return NextResponse.json({ error: "Could not save the gifted plan." }, { status: 500 });
    }

    await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: adminUser.id,
      action: "plan_gift",
      old_plan: oldPlan,
      new_plan: newPlan,
      gifted_until: giftedUntilIso,
      note: note || null,
      metadata: {
        cancelled_paid_sub: Boolean(stripeSubId && store.plan_source === "stripe"),
      },
    });

    return NextResponse.json({ ok: true, current_plan_name: newPlan, plan_source: "admin_gift" });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
