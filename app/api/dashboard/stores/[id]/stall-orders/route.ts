import { publicProblemReason } from "@/lib/issues/rules";
import { NextRequest, NextResponse, after } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import {
  computeStallReleaseAt,
  parseMaxDeliveryDays,
  countCompletedStallSales,
  refundStallOrder,
} from "@/lib/stalls/money";
import { blockingIssue } from "@/lib/issues/data";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { allRows, OPEN_PAYOUT_STATUSES, shownPayoutStatus } from "@/lib/stalls/openPayouts";
import { summarizeStallOrders, type StallOrderSummaryInput } from "@/lib/stalls/orderSummary";
import Stripe from "stripe";
import { updateOrderFulfillment } from "@/lib/commerce/fulfillment";
import { sendOrderShippedEmail } from "@/lib/email/send";
import { readStallUpgrade } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import {
  canReleaseEarlyOnBuyerConfirm,
  normalizeEarlyPayoutPolicy,
  readStallShippingConfig,
  STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
  TRACKED_AUTO_RELEASE_DAYS,
  UNTRACKED_AUTO_RELEASE_DAYS,
} from "@/lib/stalls/shipping";
import { STALL_SETUP_NOT_BOOKED_ERROR } from "@/lib/stalls/setupService";
import { hasActiveStallSetupAccess } from "@/lib/stalls/setupServiceServer";
import { isActiveStallCoOwner, recordStallAudit, type StallActorRole } from "@/lib/stalls/members";
import { sendStallOrderShippedEmail } from "@/lib/stalls/orderEmails";

async function verifyOwnerOrAdmin(storeId: string, sellerAction = false) {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, lane, current_plan_name, country, currency, seller_type, stall_shipping_config, early_payout_policy, branding, stall_upgrade")
    .eq("id", storeId)
    .maybeSingle();

  if (!store) return { error: NextResponse.json({ error: "Stall not found" }, { status: 404 }) };
  // A store that was a stall still has its stall orders to send, cancel or take back.
  if (!stallScreensStore(store)) return { error: NextResponse.json({ error: "Not a stall" }, { status: 400 }) };
  const isOwner = store.owner_id === user.id;
  const isCoOwner = !isOwner ? await isActiveStallCoOwner(admin, store.id, user.id) : false;
  let actorRole: StallActorRole = isOwner ? "owner" : isCoOwner ? "co_owner" : "admin";

  if (!isOwner && !isCoOwner) {
    if (sellerAction) {
      return {
        error: NextResponse.json(
          { error: "Only the stall owner or a co-owner can ship, cancel, or refund orders." },
          { status: 403 }
        ),
      };
    }
    const { data: profile } = await admin.from("profiles").select("is_admin, email").eq("id", user.id).maybeSingle();
    if (!profile?.is_admin) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    const { active } = await hasActiveStallSetupAccess(admin, store.id, {
      id: user.id,
      email: profile.email ?? user.email ?? null,
      is_admin: true,
    });
    if (!active) {
      return { error: NextResponse.json({ error: STALL_SETUP_NOT_BOOKED_ERROR }, { status: 403 }) };
    }
    actorRole = "admin";
  }
  return { admin, store, user, actorRole };
}

/**
 * GET /api/dashboard/stores/[id]/stall-orders
 * Lists stall orders with held-payout status, tracking, buyer protection, and withdrawal state.
 * Must-Fix 1: NEVER returns buyer_access_token to sellers.
 */
export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id);
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;

  // A co-owner of a stall that became a store handles its new store orders here too.
  const everyOrder = seesStoreOrders(store, auth.actorRole);
  const columns =
    "id, created_at, status, payment_status, refund_status, fulfillment_status, total, subtotal, shipping_cost, currency, products, address, tracking_number, shipping_carrier, shipping_service_name, shipping_speed, shipping_tracked, fulfilled_at, delivered_at, buyer_protection_fee_minor, seller_payout_minor, tax_minor, buyer_country, buyer_state, payout_status, release_at, buyer_confirmed_at, problem_reported_at, problem_reason, stripe_transfer_id, withdrawal_requested_at, withdrawal_reason, withdrawal_status, lost_dispute_id";
  let query = admin.from("orders").select(columns).eq("store_id", store.id).order("created_at", { ascending: false }).limit(100);
  query = everyOrder ? query.neq("payment_status", "pending") : query.eq("is_stall_order", true);
  const { data: latest, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // An older order whose money is still waiting must still open and be sent, however many came after it.
  const open = await allRows<OrderRow>((from, to) =>
    admin
      .from("orders")
      .select(columns)
      .eq("store_id", store.id)
      .eq("is_stall_order", true)
      .in("payout_status", OPEN_PAYOUT_STATUSES)
      .is("lost_dispute_id", null)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  if (open.error) return NextResponse.json({ error: open.error.message }, { status: 500 });
  const shown = new Set((latest ?? []).map((o: { id: string }) => o.id));
  const orders = [...(latest ?? []), ...open.data.filter((o: { id: string }) => !shown.has(o.id))];
  // The list above is limited, so the totals are counted here over every paid order in the same scope.
  const sold = await allRows<StallOrderSummaryInput>((from, to) => {
    const all = admin
      .from("orders")
      .select("status, payment_status, payout_status, refund_status, fulfillment_status, products")
      .eq("store_id", store.id)
      .in("payment_status", ["paid", "refunded"]);
    return (everyOrder ? all : all.eq("is_stall_order", true)).order("id").range(from, to);
  });
  if (sold.error) return NextResponse.json({ error: sold.error.message }, { status: 500 });
  const completedSalesRes = await countCompletedStallSales(admin, store.id);
  const earlyPolicy = normalizeEarlyPayoutPolicy(store.early_payout_policy);
  const completedSales = completedSalesRes.ok ? completedSalesRes.count : 0;
  return NextResponse.json({
    noHold: isNoHoldStall(store.id),
    summary: summarizeStallOrders(sold.data),
    earlyPayout: {
      policy: earlyPolicy,
      completedSales,
      minCompletedSales: STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
      eligible: canReleaseEarlyOnBuyerConfirm({
        policy: earlyPolicy,
        completedSales,
        readError: !completedSalesRes.ok,
      }),
    },
    orders: (orders as OrderRow[]).map(({ lost_dispute_id, ...o }) => ({
      ...o,
      payout_status: shownPayoutStatus({ payout_status: o.payout_status, lost_dispute_id }),
      problem_reason: publicProblemReason(o.problem_reason),
      products: withLinePhotos(o.products),
    })),
  });
}

type OrderRow = {
  id: string;
  problem_reason: string | null;
  payout_status: string | null;
  lost_dispute_id?: string | null;
  products?: unknown;
};

/** Store checkout saves a line's photo as `image`; these screens read `image_url`. */
const withLinePhotos = (lines: unknown) =>
  Array.isArray(lines) ? lines.map((l) => ({ ...l, image_url: l?.image_url ?? l?.image ?? null })) : lines;

const seesStoreOrders = (store: Parameters<typeof readStallUpgrade>[0], role: StallActorRole) =>
  role === "co_owner" && readStallUpgrade(store) !== null;

/** Ships a store order the way the store's own screen does. Null when this is a stall order. */
async function shipStoreOrder(
  admin: ReturnType<typeof createAdminClient>,
  storeId: string,
  body: { orderId?: string; trackingNumber?: string; carrier?: string },
  userId: string
) {
  const { data: order } = await admin
    .from("orders")
    .select("id, is_stall_order, payment_status, fulfillment_status")
    .eq("id", body.orderId!)
    .eq("store_id", storeId)
    .maybeSingle();
  if (!order || order.is_stall_order) return null;
  if (order.payment_status !== "paid" || order.fulfillment_status !== "unfulfilled") {
    return NextResponse.json({ error: "Only paid, unfulfilled orders can be marked shipped." }, { status: 400 });
  }
  const { becameShipped } = await updateOrderFulfillment(admin, {
    orderId: order.id,
    storeId,
    fulfillmentStatus: "shipped",
    trackingNumber: (body.trackingNumber || "").trim().slice(0, 120) || undefined,
    shippingCarrier: (body.carrier || "").trim().slice(0, 80) || undefined,
    updatedBy: userId,
    source: "dashboard",
  });
  if (becameShipped) {
    const stripe = process.env.STRIPE_SECRET_KEY
      ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-02-24.acacia" })
      : null;
    after(() => sendOrderShippedEmail({ admin, stripe, orderId: order.id }));
  }
  return NextResponse.json({ ok: true, releaseAt: null });
}

/**
 * POST /api/dashboard/stores/[id]/stall-orders
 * Seller order actions: ship, cancel (100% refund incl. Buyer Protection), or handle EU withdrawal.
 * Must-Fix 2: Sellers can NEVER self-declare delivery ("delivered" action removed); every action is state-gated.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id, true);
  if ("error" in auth) return auth.error;
  const { admin, store, user, actorRole } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    orderId?: string;
    action?: "ship" | "cancel" | "approve_withdrawal" | "refund_withdrawal";
    trackingNumber?: string;
    carrier?: string;
    reason?: string;
  };

  if (!body.orderId || !body.action) {
    return NextResponse.json({ error: "Missing orderId or action." }, { status: 400 });
  }

  // Refunds move the owner's money, so they stay owner-only. Co-owners can ship and approve returns.
  if ((body.action === "cancel" || body.action === "refund_withdrawal") && actorRole !== "owner") {
    return NextResponse.json(
      { error: "Only the stall owner can cancel or refund an order.", code: "STALL_OWNER_ONLY" },
      { status: 403 }
    );
  }

  const audit = (summary: string) =>
    recordStallAudit(admin, {
      storeId: store.id,
      actorUserId: user.id,
      actorEmail: user.email ?? null,
      actorRole,
      area: "Orders",
      summary,
    }).catch(() => {});

  if (body.action === "ship" && seesStoreOrders(store, actorRole)) {
    const shipped = await shipStoreOrder(admin, store.id, body, user.id);
    if (shipped) {
      if (shipped.ok) await audit(`Marked order ${body.orderId.slice(0, 8)} shipped`);
      return shipped;
    }
  }

  const { data: order } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, status, payment_status, fulfillment_status, total, shipping_service_name, shipping_speed, shipping_tracked, payout_status, problem_reported_at, withdrawal_requested_at, withdrawal_status"
    )
    .eq("id", body.orderId)
    .eq("store_id", store.id)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const now = new Date();
  const nowIso = now.toISOString();
  // On a stall without a hold the seller is normally paid before posting.
  const noHold = isNoHoldStall(store.id);
  const shippable = noHold ? ["held", "releasing", "released"] : ["held"];

  if (body.action === "ship") {
    if (
      order.payment_status !== "paid" ||
      !shippable.includes(order.payout_status) ||
      order.fulfillment_status !== "unfulfilled" ||
      order.problem_reported_at ||
      order.withdrawal_requested_at
    ) {
      return NextResponse.json(
        {
          error: noHold
            ? "Only paid, unfulfilled orders with no open issue can be marked shipped."
            : "Only paid, held, unfulfilled orders with no open issue can be marked shipped.",
        },
        { status: 400 }
      );
    }
    // A refund request only marks the order itself while the payout is held, so a paid-out order is checked here.
    if (noHold && (await blockingIssue(admin, order.id))) {
      return NextResponse.json({ error: "This order has an open refund request. Settle it first." }, { status: 400 });
    }

    const tracking = (body.trackingNumber || "").trim().slice(0, 120);
    if (order.shipping_tracked && !tracking) {
      return NextResponse.json(
        { error: "Enter a tracking number before marking a tracked order as shipped." },
        { status: 400 }
      );
    }

    // Look up expected max delivery days from seller's saved shipping service (or default by speed).
    const shippingCfg = readStallShippingConfig(store.stall_shipping_config, store.country || "GB");
    const matchedSvc = shippingCfg.services.find(
      (s) => `${s.carrierName} — ${s.serviceName}` === order.shipping_service_name
    );
    const expectedMaxDeliveryDays = parseMaxDeliveryDays(matchedSvc?.days, order.shipping_speed);

    // Posting never moves the payout date of a stall without a hold.
    const releaseAt = noHold
      ? null
      : computeStallReleaseAt({
          isDigitalOnly: false,
          tracked: Boolean(order.shipping_tracked),
          shippedAt: now,
          expectedMaxDeliveryDays,
          speed: order.shipping_speed,
        });

    const { error } = await admin
      .from("orders")
      .update({
        fulfillment_status: "shipped",
        tracking_number: tracking || null,
        shipping_carrier: (body.carrier || "").trim().slice(0, 80) || null,
        fulfilled_at: nowIso,
        ...(noHold
          ? {}
          : {
              release_at: releaseAt?.toISOString() ?? null,
              payout_hold_days: order.shipping_tracked ? TRACKED_AUTO_RELEASE_DAYS : UNTRACKED_AUTO_RELEASE_DAYS,
            }),
        updated_at: nowIso,
      })
      .eq("id", order.id)
      .eq("payment_status", "paid")
      .in("payout_status", shippable)
      .eq("fulfillment_status", "unfulfilled");

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await sendStallOrderShippedEmail(admin, order.id);
    await audit(`Marked order ${order.id.slice(0, 8)} shipped`);
    return NextResponse.json({ ok: true, releaseAt: releaseAt?.toISOString() ?? null });
  }

  if (body.action === "cancel") {
    // refundStallOrder takes a paid-out seller share back first, and refunds nothing when it cannot.
    const cancellable = order.payout_status === "held" || (noHold && order.payout_status === "released");
    if (order.payment_status !== "paid" || !cancellable) {
      return NextResponse.json(
        {
          error: noHold
            ? "Only paid orders with no open problem can be cancelled here."
            : "Only paid orders with held payouts can be cancelled here.",
        },
        { status: 400 }
      );
    }
    const res = await refundStallOrder(
      admin,
      order.id,
      body.reason?.trim() || "Cancelled by seller (100% refund including Buyer Protection)"
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    await audit(`Cancelled and refunded order ${order.id.slice(0, 8)}`);
    return NextResponse.json({ ok: true, refundId: res.refundId });
  }

  if (body.action === "approve_withdrawal") {
    if (order.payment_status !== "paid" || order.withdrawal_status !== "requested") {
      return NextResponse.json(
        { error: "No pending EU withdrawal request to approve on this order." },
        { status: 400 }
      );
    }
    const { error } = await admin
      .from("orders")
      .update({ withdrawal_status: "approved", updated_at: nowIso })
      .eq("id", order.id)
      .eq("withdrawal_status", "requested");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await audit(`Approved EU return on order ${order.id.slice(0, 8)}`);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "refund_withdrawal") {
    if (order.payment_status !== "paid" || order.withdrawal_status !== "approved") {
      return NextResponse.json(
        { error: "Approve the EU withdrawal request before issuing the return refund." },
        { status: 400 }
      );
    }
    const res = await refundStallOrder(admin, order.id, "EU 14-day withdrawal return refunded");
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    await admin
      .from("orders")
      .update({ withdrawal_status: "refunded", updated_at: nowIso })
      .eq("id", order.id);
    await audit(`Refunded EU return on order ${order.id.slice(0, 8)}`);
    return NextResponse.json({ ok: true, refundId: res.refundId });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
