import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/server";
import {
  handleStallChargeDispute,
  handleStallChargeDisputeClosed,
  handleStallChargeDisputeFundsWithdrawn,
  handleStallConnectAccountUpdated,
} from "@/lib/stalls/webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: "2025-02-24.acacia",
  });
}

/**
 * Dedicated Stripe Connect webhook endpoint (Should-Fix a).
 * Uses strictly STRIPE_CONNECT_WEBHOOK_SECRET and handles:
 * - account.updated (syncs stripe_charges_enabled, stripe_payouts_enabled, stripe_details_submitted)
 * - charge.dispute.created
 * - charge.dispute.closed (won -> held, lost -> disputed; never overwrites 'refunded')
 * - charge.dispute.funds_withdrawn
 */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "STRIPE_CONNECT_WEBHOOK_SECRET not configured" }, { status: 500 });
  }

  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const rawBody = Buffer.from(await request.arrayBuffer());
    event = getStripe().webhooks.constructEvent(rawBody, sig, secret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook verification failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const supabase = createAdminClient();

  try {
    switch (event.type) {
      case "account.updated":
        await handleStallConnectAccountUpdated(supabase, event.data.object as Stripe.Account);
        break;
      case "charge.dispute.created":
        await handleStallChargeDispute(supabase, event.data.object as Stripe.Dispute);
        break;
      case "charge.dispute.closed":
        await handleStallChargeDisputeClosed(supabase, event.data.object as Stripe.Dispute);
        break;
      case "charge.dispute.funds_withdrawn":
        await handleStallChargeDisputeFundsWithdrawn(supabase, event.data.object as Stripe.Dispute);
        break;
      default:
        break;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connect webhook handler failed";
    console.error(`[stripe-connect-webhook] Error handling ${event.type}:`, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
