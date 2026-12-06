import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { getPlan } from "@/lib/billing/plans";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

const TRAFFIC_PACK_ENV: Record<string, { env: string; gb: number }> = {
  "traffic-25gb": { env: "STRIPE_ADDON_TRAFFIC_25GB", gb: 25 },
  "traffic-100gb": { env: "STRIPE_ADDON_TRAFFIC_100GB", gb: 100 },
  "traffic-250gb": { env: "STRIPE_ADDON_TRAFFIC_250GB", gb: 250 },
};

export interface TrafficPackDeps {
  createSupabase?: typeof createServerSupabaseClient;
  createAdmin?: typeof createAdminClient;
  createCheckoutSession?: (
    stripeKey: string,
    params: Stripe.Checkout.SessionCreateParams
  ) => Promise<{ id: string; url: string | null }>;
}

export async function handleTrafficPackPost(
  request: NextRequest,
  storeId: string,
  deps: TrafficPackDeps = {}
) {
  try {
    const createSupabase = deps.createSupabase ?? createServerSupabaseClient;
    const createAdmin = deps.createAdmin ?? createAdminClient;
    const supabase = await createSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdmin();
    const { data: store } = await admin
      .from("stores")
      .select("id, owner_id, current_plan_name")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("stripe_customer_id")
      .eq("id", user.id)
      .maybeSingle();

    const resolvedPlan = resolveStorePlan(store);
    if (resolvedPlan.plan && resolvedPlan.plan.maxBandwidthGbMonthly === null) {
      return NextResponse.json(
        {
          code: "unlimited_plan",
          error: "Your plan already includes unlimited bandwidth.",
        },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const packSlug = String(body?.pack || "traffic-25gb").trim();
    const pack = TRAFFIC_PACK_ENV[packSlug];
    if (!pack) {
      return NextResponse.json(
        { error: "Unknown traffic pack", code: "unknown_addon" },
        { status: 400 }
      );
    }

    const priceId = process.env[pack.env];
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!priceId || !stripeKey) {
      return NextResponse.json(
        { error: "Traffic pack checkout is not configured yet", code: "addon_price_missing" },
        { status: 503 }
      );
    }

    const origin = request.nextUrl.origin;
    const params: Stripe.Checkout.SessionCreateParams = {
      ...(profile?.stripe_customer_id
        ? { customer: profile.stripe_customer_id }
        : { customer_email: user.email }),
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "payment",
      success_url: `${origin}/dashboard/settings?traffic_pack_success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/settings?traffic_pack_canceled=true`,
      metadata: {
        userId: user.id,
        storeId,
        planSlug: resolvedPlan.slug || "",
        source: "buy_extras",
        addons: packSlug,
      },
    };

    const session = deps.createCheckoutSession
      ? await deps.createCheckoutSession(stripeKey, params)
      : await new Stripe(stripeKey).checkout.sessions.create(params);

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to start traffic pack checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  return handleTrafficPackPost(request, storeId);
}
