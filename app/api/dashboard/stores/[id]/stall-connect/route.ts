import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { currencyForCountry, isLaunchCountryEnabled } from "@/lib/stalls/currencies";
import { countCompletedStallSales } from "@/lib/stalls/money";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { allRows, OPEN_PAYOUT_STATUSES, shownPayoutStatus } from "@/lib/stalls/openPayouts";
import { canReleaseEarlyOnBuyerConfirm, normalizeEarlyPayoutPolicy, STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES } from "@/lib/stalls/shipping";
import { isStallStore } from "@/lib/stalls/plans";
import { stallScreensStore } from "@/lib/stalls/upgraded";
import { stripeBusinessTypeForSeller } from "@/lib/stalls/sellerKind";

/** `upgradedOk`: a store that was a stall still has stall orders whose money its owner needs to see. */
async function verifyOwnerOrAdmin(storeId: string, upgradedOk = false) {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const admin = createAdminClient();
  const { data: store } = await admin
    .from("stores")
    .select(
      "id, owner_id, name, lane, current_plan_name, country, currency, seller_type, trader_kind, business_contact, stripe_account_id, stripe_connect_type, stripe_charges_enabled, stripe_payouts_enabled, stripe_details_submitted, trader_business_name, trader_business_address, trader_registration_number, trader_verified_at, early_payout_policy, stall_upgrade"
    )
    .eq("id", storeId)
    .maybeSingle();

  if (!store) return { error: NextResponse.json({ error: "Stall not found" }, { status: 404 }) };
  if (!(upgradedOk ? stallScreensStore(store) : isStallStore(store))) {
    return { error: NextResponse.json({ error: "Not a stall" }, { status: 400 }) };
  }
  if (store.owner_id !== user.id) {
    return {
      error: NextResponse.json(
        { error: "Only the stall owner can manage payouts and bank details." },
        { status: 403 }
      ),
    };
  }
  return { admin, store, user };
}

/**
 * GET /api/dashboard/stores/[id]/stall-connect
 * Returns saved Stripe Connect Express status and held/released/frozen payout totals immediately.
 * Pass ?refresh=1 to sync live status from Stripe (writing only when values change).
 */
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id, true);
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;

  const shouldRefreshStripe = req.nextUrl.searchParams.get("refresh") === "1";

  let chargesEnabled = Boolean(store.stripe_charges_enabled);
  let payoutsEnabled = Boolean(store.stripe_payouts_enabled);
  let detailsSubmitted = Boolean(store.stripe_details_submitted);
  let verifiedAt = store.trader_verified_at as string | null;

  // Every stall order: the totals are what we owe the seller, so none may be left out.
  const ordersPromise = allRows<{ id: string; payout_status: string; seller_payout_minor: number | null; lost_dispute_id?: string | null }>((from, to) =>
    admin
      .from("orders")
      .select(
        "id, created_at, currency, seller_payout_minor, buyer_protection_fee_minor, payout_status, release_at, stripe_transfer_id, shipping_service_name, lost_dispute_id"
      )
      .eq("store_id", store.id)
      .eq("is_stall_order", true)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );

  if (shouldRefreshStripe && store.stripe_account_id) {
    try {
      const acct = await stripe.accounts.retrieve(store.stripe_account_id);
      const nextChargesEnabled = Boolean(acct.charges_enabled);
      const nextPayoutsEnabled = Boolean(acct.payouts_enabled);
      const nextDetailsSubmitted = Boolean(acct.details_submitted);
      const ready = nextChargesEnabled && nextPayoutsEnabled;
      const autoVerifyIndividual =
        ready && store.seller_type === "trader" && store.trader_kind === "individual" && !verifiedAt;
      const changed =
        nextChargesEnabled !== chargesEnabled ||
        nextPayoutsEnabled !== payoutsEnabled ||
        nextDetailsSubmitted !== detailsSubmitted ||
        autoVerifyIndividual;

      chargesEnabled = nextChargesEnabled;
      payoutsEnabled = nextPayoutsEnabled;
      detailsSubmitted = nextDetailsSubmitted;

      if (changed) {
        const biz = (store.business_contact && typeof store.business_contact === "object"
          ? store.business_contact
          : {}) as Record<string, unknown>;
        if (autoVerifyIndividual) {
          verifiedAt = new Date().toISOString();
        }
        await admin
          .from("stores")
          .update({
            stripe_charges_enabled: chargesEnabled,
            stripe_payouts_enabled: payoutsEnabled,
            stripe_details_submitted: detailsSubmitted,
            stripe_connected: ready,
            ...(autoVerifyIndividual
              ? {
                  trader_verified_at: verifiedAt,
                  ...(!store.trader_business_name && typeof biz.businessName === "string" && biz.businessName.trim()
                    ? { trader_business_name: biz.businessName.trim() }
                    : {}),
                  ...(!store.trader_business_address && typeof biz.address === "string" && biz.address.trim()
                    ? { trader_business_address: biz.address.trim() }
                    : {}),
                }
              : {}),
          })
          .eq("id", store.id);
      }
    } catch (err) {
      console.warn("[stall-connect] Unable to refresh Stripe account:", err);
    }
  }

  const [{ data: rows, error: ordersError }, completedSalesRes] = await Promise.all([
    ordersPromise,
    countCompletedStallSales(admin, store.id),
  ]);
  if (ordersError) return NextResponse.json({ error: "Could not load your payouts." }, { status: 500 });
  // A lost dispute is finished, so it is in neither the totals nor the older orders still listed.
  const orders = rows.map(({ lost_dispute_id, ...o }) => ({
    ...o,
    payout_status: shownPayoutStatus({ payout_status: o.payout_status, lost_dispute_id }),
  }));
  const earlyPolicy = normalizeEarlyPayoutPolicy(store.early_payout_policy);
  const completedSales = completedSalesRes.ok ? completedSalesRes.count : 0;
  const earlyPayoutEligible = canReleaseEarlyOnBuyerConfirm({
    policy: earlyPolicy,
    completedSales,
    readError: !completedSalesRes.ok,
  });

  let heldMinor = 0;
  let releasedMinor = 0;
  let frozenMinor = 0;
  let refundedMinor = 0;

  for (const o of orders) {
    const amt = Math.max(0, Number(o.seller_payout_minor || 0));
    if (o.payout_status === "held" || o.payout_status === "releasing") heldMinor += amt;
    else if (o.payout_status === "released") releasedMinor += amt;
    else if (o.payout_status === "frozen" || o.payout_status === "disputed") frozenMinor += amt;
    else if (o.payout_status === "refunded") refundedMinor += amt;
  }

  const countryCode = (store.country || "GB").toUpperCase();
  return NextResponse.json({
    accountId: store.stripe_account_id,
    connectType: store.stripe_connect_type || "express",
    chargesEnabled,
    payoutsEnabled,
    detailsSubmitted,
    countryCode,
    currency: currencyForCountry(countryCode),
    sellerType: store.seller_type || "private",
    traderKind: store.trader_kind === "individual" || store.trader_kind === "company" ? store.trader_kind : null,
    trader: {
      businessName: store.trader_business_name || "",
      businessAddress: store.trader_business_address || "",
      registrationNumber: store.trader_registration_number || "",
      verifiedAt,
    },
    noHold: isNoHoldStall(store.id),
    earlyPayout: {
      policy: earlyPolicy,
      completedSales,
      minCompletedSales: STALL_EARLY_PAYOUT_MIN_COMPLETED_SALES,
      eligible: earlyPayoutEligible,
    },
    balances: { heldMinor, releasedMinor, frozenMinor, refundedMinor },
    // The latest 50, and every older one whose money is still waiting.
    payouts: orders.filter((o, i) => i < 50 || OPEN_PAYOUT_STATUSES.includes(o.payout_status)),
  });
}

/**
 * POST /api/dashboard/stores/[id]/stall-connect
 * Starts Stripe Connect Express onboarding (separate charges & transfers) or opens Express dashboard.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const body = (await req.json().catch(() => ({}))) as { action?: "onboard" | "dashboard" };
  // An upgraded store sets Stripe up in its own settings; here it can only open the Express dashboard.
  const auth = await verifyOwnerOrAdmin(id, body.action === "dashboard");
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;
  if (!isStallStore(store) && !store.stripe_account_id) {
    return NextResponse.json({ error: "Set up Stripe in your store settings." }, { status: 400 });
  }
  const countryCode = (store.country || "GB").toUpperCase();
  if (!isLaunchCountryEnabled(countryCode)) {
    return NextResponse.json(
      { error: "Stalls payouts are currently available in the UK, the US, and EU countries." },
      { status: 400 }
    );
  }

  try {
    let accountId = store.stripe_account_id as string | null;

    if (body.action === "dashboard" && accountId) {
      const login = await stripe.accounts.createLoginLink(accountId);
      return NextResponse.json({ url: login.url });
    }

    if (!accountId) {
      const businessType = stripeBusinessTypeForSeller(store.seller_type, store.trader_kind);
      const account = await stripe.accounts.create({
        type: "express",
        country: countryCode,
        ...(businessType ? { business_type: businessType } : {}),
        capabilities: {
          transfers: { requested: true },
          card_payments: { requested: true },
        },
        metadata: {
          store_id: store.id,
          lane: "stall",
          platform: "PixeoCommerce",
        },
      });
      accountId = account.id;
      await admin
        .from("stores")
        .update({
          stripe_account_id: accountId,
          stripe_connect_type: "express",
          currency: currencyForCountry(countryCode),
        })
        .eq("id", store.id);
    }

    const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3017";
    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/dashboard/stall/payouts?connect=refresh`,
      return_url: `${origin}/dashboard/stall/payouts?connect=return`,
      type: "account_onboarding",
    });

    return NextResponse.json({ url: link.url, accountId });
  } catch (err) {
    console.error("[stall-connect] Stripe Express error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not start Stripe Connect Express setup." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/dashboard/stores/[id]/stall-connect
 * Saves Trader business details for verification before selling.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await verifyOwnerOrAdmin(id);
  if ("error" in auth) return auth.error;
  const { admin, store } = auth;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const businessName = typeof body.businessName === "string" ? body.businessName.trim().slice(0, 140) : "";
  const businessAddress =
    typeof body.businessAddress === "string" ? body.businessAddress.trim().slice(0, 300) : "";
  const registrationNumber =
    typeof body.registrationNumber === "string" ? body.registrationNumber.trim().slice(0, 80) : "";

  if (!businessName || !businessAddress || !registrationNumber) {
    return NextResponse.json(
      { error: "Enter your business name, registered address, and registration number." },
      { status: 400 }
    );
  }

  const { error } = await admin
    .from("stores")
    .update({
      trader_business_name: businessName,
      trader_business_address: businessAddress,
      trader_registration_number: registrationNumber,
    })
    .eq("id", store.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, pendingVerification: !store.trader_verified_at });
}
