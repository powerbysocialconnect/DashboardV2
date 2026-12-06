import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";

const TRAFFIC_PACK_ENV: Record<string, { env: string; gb: number }> = {
  "traffic-25gb": { env: "STRIPE_ADDON_TRAFFIC_25GB", gb: 25 },
  "traffic-100gb": { env: "STRIPE_ADDON_TRAFFIC_100GB", gb: 100 },
  "traffic-250gb": { env: "STRIPE_ADDON_TRAFFIC_250GB", gb: 250 },
};

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id: storeId } = await props.params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: store } = await admin
      .from("stores")
      .select("id, owner_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

    const { data: profile } = await admin
      .from("profiles")
      .select("stripe_customer_id, subscription_plan")
      .eq("id", user.id)
      .maybeSingle();

    const stripe = new Stripe(stripeKey);
    const origin = request.nextUrl.origin;

    const session = await stripe.checkout.sessions.create({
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
        planSlug: profile?.subscription_plan || "",
        source: "buy_extras",
        addons: packSlug,
      },
    });

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to start traffic pack checkout";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
