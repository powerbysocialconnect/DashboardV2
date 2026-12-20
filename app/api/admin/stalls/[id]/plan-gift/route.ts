import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { siteSubscription, type SubscriptionFields } from "@/lib/billing/siteSubscription";
import { renderGiftGranted } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import type { StallPlanTier } from "@/lib/stalls/plans";

const TIER_TO_SLUG: Record<StallPlanTier, "stall-basic" | "stall-plus" | "stall-pro"> = {
  basic: "stall-basic",
  plus: "stall-plus",
  pro: "stall-pro",
};

const ENDED_SUB_STATUSES = new Set(["canceled", "cancelled", "incomplete_expired"]);

/**
 * POST /api/admin/stalls/[id]/plan-gift
 * Gives any stall Basic / Plus / Pro free (plan_source = 'admin_gift') with optional end date and note.
 * Reads any active paid Stripe subscription from store_billing_settings (or the owner's profile
 * if it pays for this stall), warns before saving, and cancels at period end.
 * If Stripe cancel fails or STRIPE_SECRET_KEY is missing, returns 502 and does not gift.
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
      if (parsedDate.getTime() <= Date.now()) {
        return NextResponse.json({ error: "End date must be in the future." }, { status: 400 });
      }
      giftedUntilIso = parsedDate.toISOString();
    }

    const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
    const confirmCancelPaid = body.confirmCancelPaid === true;

    const { data: store, error: storeErr } = await admin
      .from("stores")
      .select("id, name, lane, owner_id, current_plan_name, plan_source")
      .eq("id", storeId)
      .maybeSingle();

    if (storeErr || !store || store.lane !== "stall") {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const [{ data: billing }, { data: account }, { count: ownerSiteCount }] = await Promise.all([
      admin
        .from("store_billing_settings")
        .select("stripe_subscription_id, subscription_plan, subscription_status, subscription_frequency")
        .eq("store_id", storeId)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("stripe_subscription_id, subscription_plan, subscription_status, subscription_frequency")
        .eq("id", store.owner_id)
        .maybeSingle(),
      admin
        .from("stores")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", store.owner_id)
        .neq("public_status", "trashed"),
    ]);

    const resolvedSub = siteSubscription({
      sitePlan: store.current_plan_name,
      billing: (billing as SubscriptionFields | null) ?? null,
      account: (account as SubscriptionFields | null) ?? null,
      ownerSiteCount: ownerSiteCount ?? 1,
    });

    const activeSubId =
      resolvedSub.subscriptionId && !ENDED_SUB_STATUSES.has((resolvedSub.status ?? "").toLowerCase())
        ? resolvedSub.subscriptionId
        : null;

    if (activeSubId) {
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

      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        return NextResponse.json(
          { error: "Stripe is not configured; cannot cancel the active paid subscription." },
          { status: 502 }
        );
      }

      const stripe = new Stripe(stripeKey, {
        apiVersion: "2025-02-24.acacia",
      });
      try {
        await stripe.subscriptions.update(activeSubId, {
          cancel_at_period_end: true,
        });
      } catch (stripeErr) {
        console.error("[admin/stalls/plan-gift] Stripe cancel failed:", stripeErr);
        return NextResponse.json(
          { error: "Could not cancel the active Stripe subscription; free plan was not saved." },
          { status: 502 }
        );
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
        cancelled_paid_sub: Boolean(activeSubId),
        ...(activeSubId ? { cancelled_subscription_id: activeSubId } : {}),
      },
    });

    if (tier !== "basic") {
      const { data: owner } = await admin
        .from("profiles")
        .select("email, full_name")
        .eq("id", store.owner_id)
        .maybeSingle();
      const ownerEmail = owner?.email?.trim();
      if (ownerEmail) {
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
        const endsOn = giftedUntilIso
          ? new Date(giftedUntilIso).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : "further notice";
        const rendered = renderGiftGranted({
          stallName: store.name,
          firstName: String(owner?.full_name || "").trim().split(/\s+/)[0] || null,
          planCode: newPlan,
          endsOn,
          note: note || null,
          dashboardUrl: `${appUrl}/dashboard/stall`,
        });
        await sendResendEmail({
          to: ownerEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          idempotencyKey: `stall-gift-granted-${storeId}-${newPlan}-${giftedUntilIso ? giftedUntilIso.slice(0, 10) : "open"}`,
        }).catch((err) => console.error("[admin/stalls/plan-gift] email failed:", err));
      }
    }

    return NextResponse.json({
      ok: true,
      current_plan_name: newPlan,
      plan_source: "admin_gift",
      cancelled_paid_sub: Boolean(activeSubId),
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
