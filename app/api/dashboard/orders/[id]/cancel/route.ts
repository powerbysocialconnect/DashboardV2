import { NextRequest, NextResponse, after } from "next/server";
import Stripe from "stripe";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { processOrderCancel, type OrderRecordForAction } from "@/lib/commerce/refundHandler";
import { blockingIssue } from "@/lib/issues/data";
import { sendOrderCancelledEmail } from "@/lib/email/send";

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const reason = body?.reason ? String(body.reason) : null;

    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select(
        "id, store_id, total, currency, status, payment_status, fulfillment_status, refund_status, refunded_amount, stripe_payment_intent_id, products, stores!inner(owner_id, stripe_account_id)"
      )
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const owner = (order as unknown as OrderRecordForAction).stores?.owner_id;
    if (owner === user.id && (await blockingIssue(admin, order.id)) === "approved") {
      return NextResponse.json(
        { error: "A refund on this order is already being sent. Try again in a few minutes." },
        { status: 409 }
      );
    }

    const stripe = process.env.STRIPE_SECRET_KEY
      ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-02-24.acacia" })
      : null;

    const result = await processOrderCancel({
      supabase: admin,
      stripeClient: stripe,
      order: order as unknown as OrderRecordForAction,
      ownerId: user.id,
      reason,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    after(() =>
      sendOrderCancelledEmail({
        admin,
        stripe,
        orderId: id,
        refundedAmount: result.refundedAmount,
        reason,
      })
    );

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Cancellation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
