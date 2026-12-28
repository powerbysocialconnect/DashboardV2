import { loadIssueOrder } from "@/lib/issues/data";
import { issueFailure, openIssue } from "@/lib/issues/http";
import { publicProblemReason } from "@/lib/issues/rules";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  countCompletedStallSales,
  isEuWithdrawalEligible,
  releaseStallOrderPayout,
  verifyOrderBuyerToken,
} from "@/lib/stalls/money";
import { canReleaseEarlyOnBuyerConfirm, normalizeEarlyPayoutPolicy } from "@/lib/stalls/shipping";
import { shownPayoutStatus } from "@/lib/stalls/openPayouts";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { buyerOwnsOrder } from "@/lib/stalls/buyerOrders";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";

async function lookupPublicStallForOrder(admin: ReturnType<typeof createAdminClient>, orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const { data: orderRow } = await admin
    .from("orders")
    .select("store_id")
    .eq("id", orderId)
    .eq("is_stall_order", true)
    .maybeSingle();
  if (!orderRow?.store_id) return null;
  const { data: store } = await admin
    .from("stores")
    .select("name, subdomain")
    .eq("id", orderRow.store_id)
    .maybeSingle();
  return store ? { name: store.name, subdomain: store.subdomain } : null;
}

async function loadBuyerOrder(req: NextRequest, orderId: string, token: string | null) {
  const admin = createAdminClient();
  const allowed = await checkStallRateLimit(
    admin,
    `order-portal:${extractClientIp(req)}:${orderId}`,
    30,
    300
  );
  if (!allowed) {
    return {
      error: NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        { status: 429 }
      ),
    };
  }

  // The private link, or the signed-in buyer this order is saved to.
  const allowedIn =
    (await verifyOrderBuyerToken(admin, orderId, token)) || (await buyerOwnsOrder(admin, req, orderId));
  if (!allowedIn) {
    const stall = await lookupPublicStallForOrder(admin, orderId);
    return {
      error: NextResponse.json(
        {
          error: `This order link has expired or isn't valid. Check your latest email from ${stall?.name || "the stall"}.`,
          code: "invalid_token",
          stall,
        },
        { status: token ? 404 : 403 }
      ),
    };
  }

  const { data: order, error: orderError } = await admin
    .from("orders")
    .select(
      "id, store_id, created_at, status, payment_status, fulfillment_status, total, subtotal, discount_amount, discount_minor, shipping_cost, tax_minor, currency, products, tracking_number, shipping_carrier, shipping_service_name, shipping_speed, shipping_tracked, fulfilled_at, delivered_at, buyer_protection_fee_minor, seller_payout_minor, buyer_country, payout_status, payout_released_at, release_at, buyer_confirmed_at, problem_reported_at, problem_reason, digital_waiver_accepted_at, digital_download_count, withdrawal_requested_at, withdrawal_reason, withdrawal_status, seller_type_at_purchase, lost_dispute_id"
    )
    .eq("id", orderId)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (orderError) {
    console.error("[stalls/orders GET] Failed to load order", { orderId, code: orderError.code, message: orderError.message });
    return {
      error: NextResponse.json(
        {
          error: "Could not load this order right now. Please try again in a moment.",
          code: "order_load_failed",
          stall: null,
        },
        { status: 500 }
      ),
    };
  }

  if (!order) {
    return {
      error: NextResponse.json(
        {
          error: "This order link has expired or isn't valid. Check your latest email from the stall.",
          code: "invalid_token",
          stall: null,
        },
        { status: 404 }
      ),
    };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, name, subdomain, seller_type, business_contact, stall_upgrade")
    .eq("id", order.store_id)
    .maybeSingle();

  return { admin, order, store };
}

/** On a stall without a hold, confirming only tells the seller it arrived. It never moves money. */
function canConfirmArrival(
  order: {
    payment_status: string;
    payout_status: string | null;
    fulfillment_status: string | null;
    buyer_confirmed_at: string | null;
    problem_reported_at: string | null;
    withdrawal_requested_at: string | null;
  },
  isDigitalOnly: boolean
) {
  return (
    !isDigitalOnly &&
    order.payment_status === "paid" &&
    ["held", "releasing", "released"].includes(order.payout_status ?? "") &&
    ["shipped", "delivered"].includes(order.fulfillment_status ?? "") &&
    !order.buyer_confirmed_at &&
    !order.problem_reported_at &&
    !order.withdrawal_requested_at
  );
}

/**
 * GET /api/stalls/orders/[orderId]?token=...
 * Buyer order status (no account required).
 */
export async function GET(req: NextRequest, props: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await props.params;
  const token = req.nextUrl.searchParams.get("token");
  const loaded = await loadBuyerOrder(req, orderId, token);
  if ("error" in loaded) return loaded.error;
  const { order, store } = loaded;

  const items = Array.isArray(order.products)
    ? (order.products as Array<{ product_id: string; name: string; quantity: number; price: number; digital?: boolean; meta?: string; image_url?: string | null }>)
    : [];
  // Orders from the older checkout keep the photo as `image`.
  const shownItems = items.map((i) => ({ ...i, image_url: i.image_url ?? (i as { image?: string | null }).image ?? null }));
  const isDigitalOnly = items.length > 0 && items.every((i) => i.digital === true);
  const noHold = isNoHoldStall(order.store_id);
  const canWithdrawEu = isEuWithdrawalEligible({
    sellerType: order.seller_type_at_purchase ?? store?.seller_type,
    buyerCountry: order.buyer_country,
    isDigitalOnly,
    digitalWaiverAcceptedAt: order.digital_waiver_accepted_at,
    deliveredAt: order.delivered_at,
    status: order.status,
    paymentStatus: order.payment_status,
    withdrawalStatus: order.withdrawal_status,
  });

  return NextResponse.json(
    {
      order: {
        id: order.id,
        createdAt: order.created_at,
        status: order.status,
        paymentStatus: order.payment_status,
        fulfillmentStatus: order.fulfillment_status,
        currency: order.currency || "GBP",
        total: order.total,
        subtotal: order.subtotal,
        discountMinor:
          order.discount_minor != null && Number(order.discount_minor) > 0
            ? Math.round(Number(order.discount_minor))
            : order.discount_amount != null && Number(order.discount_amount) > 0
              ? Math.round(Number(order.discount_amount) * 100)
              : 0,
        shippingCost: order.shipping_cost,
        taxMinor: order.tax_minor,
        buyerProtectionFeeMinor: order.buyer_protection_fee_minor,
        items: shownItems,
        trackingNumber: order.tracking_number,
        shippingCarrier: order.shipping_carrier,
        shippingServiceName: order.shipping_service_name,
        shippingSpeed: order.shipping_speed,
        shippingTracked: order.shipping_tracked,
        fulfilledAt: order.fulfilled_at,
        deliveredAt: order.delivered_at,
        payoutStatus: shownPayoutStatus(order),
        payoutReleasedAt: order.payout_released_at ?? null,
        releaseAt: order.release_at,
        buyerConfirmedAt: order.buyer_confirmed_at,
        problemReportedAt: order.problem_reported_at,
        problemReason: publicProblemReason(order.problem_reason),
        digitalWaiverAcceptedAt: order.digital_waiver_accepted_at,
        digitalDownloadCount: order.digital_download_count,
        withdrawalRequestedAt: order.withdrawal_requested_at,
        withdrawalReason: order.withdrawal_reason,
        withdrawalStatus: order.withdrawal_status,
        canWithdrawEu: canWithdrawEu && !order.lost_dispute_id,
        noHold,
        canConfirmAllGood: noHold
          ? canConfirmArrival(order, isDigitalOnly)
          : order.payment_status === "paid" &&
            order.payout_status === "held" &&
            !order.buyer_confirmed_at &&
            !order.problem_reported_at &&
            !order.withdrawal_requested_at,
        canReportProblem:
          order.payment_status === "paid" &&
          (order.payout_status === "held" || (noHold && order.payout_status === "released")) &&
          !order.problem_reported_at,
      },
      stall: store
        ? {
            name: store.name,
            subdomain: store.subdomain,
            trader: store.seller_type === "trader",
            upgraded: Boolean(store.stall_upgrade),
            contact: store.seller_type === "trader" ? store.business_contact : null,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
  );
}

/**
 * POST /api/stalls/orders/[orderId]
 * Buyer actions: "confirm" (All good -> immediate payout release, or only "it arrived" on a stall without a hold), "problem" (opens a refund request),
 * or "withdrawal" (EU 14-day return right for Trader stalls). All require payment_status = 'paid'.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await props.params;
  const body = (await req.json().catch(() => ({}))) as {
    token?: string;
    action?: "confirm" | "problem" | "withdrawal";
    reason?: string;
  };

  // Without the private link the sign-in cookie decides, so the request must come from our own page.
  if (!body.token && !sameOrigin(req)) {
    return NextResponse.json({ error: "Please try again from your order page." }, { status: 403 });
  }
  const loaded = await loadBuyerOrder(req, orderId, body.token ?? null);
  if ("error" in loaded) return loaded.error;
  const { admin, order, store } = loaded;
  const nowIso = new Date().toISOString();

  // Should-Fix (i): All buyer actions require payment_status = 'paid'.
  if (order.payment_status !== "paid") {
    return NextResponse.json(
      { error: "This action is only available on paid orders." },
      { status: 400 }
    );
  }

  if (body.action === "confirm" && isNoHoldStall(order.store_id)) {
    const lines = Array.isArray(order.products) ? (order.products as Array<{ digital?: boolean }>) : [];
    if (!canConfirmArrival(order, lines.length > 0 && lines.every((i) => i.digital === true))) {
      return NextResponse.json({ error: "This order cannot be confirmed right now." }, { status: 400 });
    }
    const { error } = await admin
      .from("orders")
      .update({ buyer_confirmed_at: nowIso, updated_at: nowIso })
      .eq("id", order.id)
      .eq("payment_status", "paid");
    if (error) return NextResponse.json({ error: "Could not save that. Please try again." }, { status: 500 });
    return NextResponse.json({ ok: true, payoutStatus: order.payout_status });
  }

  if (body.action === "confirm") {
    if (order.problem_reported_at || order.withdrawal_requested_at) {
      return NextResponse.json({ error: "This order cannot be confirmed right now." }, { status: 400 });
    }
    if (order.buyer_confirmed_at) {
      return NextResponse.json({
        ok: true,
        alreadyConfirmed: true,
        payoutStatus: order.payout_status,
        releasedEarly: false,
      });
    }
    if (order.payout_status !== "held") {
      return NextResponse.json({ error: "This order cannot be confirmed right now." }, { status: 400 });
    }

    // Conditional claim: only the first tap saves buyer_confirmed_at and decides early release.
    const { data: claimed, error: claimErr } = await admin
      .from("orders")
      .update({ buyer_confirmed_at: nowIso, updated_at: nowIso })
      .eq("id", order.id)
      .eq("payment_status", "paid")
      .eq("payout_status", "held")
      .is("buyer_confirmed_at", null)
      .is("problem_reported_at", null)
      .is("withdrawal_requested_at", null)
      .select("id")
      .maybeSingle();

    if (claimErr) {
      return NextResponse.json({ error: "Could not save that. Please try again." }, { status: 500 });
    }
    if (!claimed) {
      const { data: latest } = await admin
        .from("orders")
        .select("payout_status, buyer_confirmed_at")
        .eq("id", order.id)
        .maybeSingle();
      if (latest?.buyer_confirmed_at) {
        return NextResponse.json({
          ok: true,
          alreadyConfirmed: true,
          payoutStatus: latest.payout_status ?? order.payout_status,
          releasedEarly: false,
        });
      }
      return NextResponse.json({ error: "This order cannot be confirmed right now." }, { status: 409 });
    }

    // Read store policy and (when automatic) completed sales count; fail closed on any error.
    const { data: storePolicyRow, error: policyErr } = await admin
      .from("stores")
      .select("early_payout_policy")
      .eq("id", order.store_id)
      .maybeSingle();

    if (policyErr || !storePolicyRow) {
      return NextResponse.json({ ok: true, payoutStatus: "held", releasedEarly: false });
    }

    const policy = normalizeEarlyPayoutPolicy(storePolicyRow.early_payout_policy);
    let eligible = false;
    if (policy === "always") {
      eligible = true;
    } else if (policy === "automatic") {
      const countRes = await countCompletedStallSales(admin, order.store_id);
      eligible = countRes.ok && canReleaseEarlyOnBuyerConfirm({ policy, completedSales: countRes.count });
    }

    if (!eligible) {
      return NextResponse.json({ ok: true, payoutStatus: "held", releasedEarly: false });
    }

    // If Stripe refuses an eligible early release, keep confirmation saved and let the daily job pay on release_at.
    const release = await releaseStallOrderPayout(admin, order.id);
    if (!release.ok) {
      console.error("[stalls/orders confirm] Early release failed; daily job will release on release_at", {
        orderId: order.id,
        error: release.error,
      });
      return NextResponse.json({ ok: true, payoutStatus: "held", releasedEarly: false });
    }
    return NextResponse.json({ ok: true, payoutStatus: "released", transferId: release.transferId, releasedEarly: true });
  }

  // From the older order page. It opens the same refund request as the new form, for the whole order.
  if (body.action === "problem") {
    try {
      const full = await loadIssueOrder(admin, order.id);
      if (!full) return NextResponse.json({ error: "We could not find that order." }, { status: 404 });
      const who = body.token ? { userId: null, link: true } : { userId: full.buyer_user_id, link: false };
      const opened = await openIssue(admin, full, who, { reason: "other", description: body.reason });
      if ("error" in opened) return opened.error;
      return NextResponse.json({ ok: true, payoutStatus: full.payout_status === "held" ? "frozen" : full.payout_status });
    } catch (err) {
      return issueFailure(err);
    }
  }

  if (body.action === "withdrawal") {
    const items = Array.isArray(order.products) ? (order.products as Array<{ digital?: boolean }>) : [];
    const isDigitalOnly = items.length > 0 && items.every((i) => i.digital === true);
    const eligible = isEuWithdrawalEligible({
      sellerType: order.seller_type_at_purchase ?? store?.seller_type,
      buyerCountry: order.buyer_country,
      isDigitalOnly,
      digitalWaiverAcceptedAt: order.digital_waiver_accepted_at,
      deliveredAt: order.delivered_at,
      status: order.status,
      paymentStatus: order.payment_status,
      withdrawalStatus: order.withdrawal_status,
    });
    if (!eligible) {
      return NextResponse.json(
        { error: "EU 14-day withdrawal is not available for this order." },
        { status: 400 }
      );
    }
    await admin
      .from("orders")
      .update({
        payout_status: order.payout_status === "held" ? "frozen" : order.payout_status,
        withdrawal_requested_at: nowIso,
        withdrawal_reason: (body.reason || "EU 14-day statutory withdrawal").trim().slice(0, 400),
        withdrawal_status: "requested",
        updated_at: nowIso,
      })
      .eq("id", order.id)
      .eq("payment_status", "paid");
    return NextResponse.json({ ok: true, withdrawalStatus: "requested" });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
