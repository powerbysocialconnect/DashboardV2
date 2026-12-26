import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isSiteModeStore } from "@/lib/themes/siteMode";

/**
 * POST /api/dashboard/stores/[id]/connect-stripe
 * Initializes Stripe Connect onboarding for a merchant store.
 */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const userClient = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  try {
    // 1. Fetch store and verify ownership
    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select("id, owner_id, name, stripe_account_id, currency, public_status, lane, branding, current_plan_name")
      .eq("id", storeId)
      .single();

    if (storeError || !store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    if (store.owner_id !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.is_admin) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (store.public_status === "trashed") {
      return NextResponse.json({ error: "Cannot connect Stripe on a trashed store" }, { status: 403 });
    }

    let accountId = store.stripe_account_id;

    // 2. Create Stripe Account if it doesn't exist
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "standard", // Standard Connect is best for this use case
        business_type: "individual",
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        settings: {
          payouts: {
            schedule: { interval: "manual" },
          },
        },
        metadata: {
          store_id: storeId,
          platform: "PixeoCommerce",
        },
      });

      accountId = account.id;

      // Update store with the new account ID
      await supabase
        .from("stores")
        .update({ stripe_account_id: accountId })
        .eq("id", storeId);
    }

    // 3. Create Account Link for onboarding
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com";
    
    // A website connects Stripe for booking deposits, so it comes back to Bookings.
    const from = isSiteModeStore(store) ? "?from=bookings" : "";

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${baseUrl}/api/dashboard/stores/${storeId}/connect-stripe/refresh${from}`,
      return_url: `${baseUrl}/api/dashboard/stores/${storeId}/connect-stripe/callback${from}`,
      type: "account_onboarding",
    });

    return NextResponse.json({ url: accountLink.url });
  } catch (error) {
    console.error("[connect-stripe] Initialization error:", error);
    const message = error instanceof Error ? error.message : "Failed to initialize Stripe Connect";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
