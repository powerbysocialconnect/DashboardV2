import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { completeOnboardingTask } from "@/lib/stores/onboarding";

/**
 * GET /api/dashboard/stores/[id]/connect-stripe/callback
 * Handles the return from Stripe after onboarding.
 */
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const storeId = params.id;
  const page = request.nextUrl.searchParams.get("from") === "bookings" ? "bookings" : "settings";
  const back = (result: string) => new URL(`/dashboard/${page}?stripe=${result}`, request.nextUrl.origin);
  const userClient = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return NextResponse.redirect(new URL("/login", request.nextUrl.origin));
  }

  const supabase = createAdminClient();

  try {
    // 1. Fetch store and verify ownership
    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select("owner_id, stripe_account_id")
      .eq("id", storeId)
      .single();

    if (storeError || !store?.stripe_account_id) {
      console.error("[connect-stripe-callback] Store or Account ID not found");
      return NextResponse.redirect(back("error"));
    }

    if (store.owner_id !== user.id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile?.is_admin) {
        return NextResponse.redirect(back("forbidden"));
      }
    }

    // 2. Retrieve account details from Stripe to verify status
    const account = await stripe.accounts.retrieve(store.stripe_account_id);
    const isReady = Boolean(account.details_submitted && account.charges_enabled);

    if (isReady) {
      // 3. Mark the store as connected in the database
      await supabase
        .from("stores")
        .update({ stripe_connected: true })
        .eq("id", storeId);

      // 4. Mark the onboarding task as completed
      try {
        await completeOnboardingTask(supabase, storeId, "connect_payments");
      } catch (err) {
        console.warn("[connect-stripe-callback] Could not mark task as completed:", err);
      }

      return NextResponse.redirect(back("connected"));
    } else {
      // Not fully finished
      return NextResponse.redirect(back("incomplete"));
    }
  } catch (error) {
    console.error("[connect-stripe-callback] Error:", error);
    return NextResponse.redirect(back("error"));
  }
}
