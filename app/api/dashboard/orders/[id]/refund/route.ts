import { NextRequest, NextResponse, after } from "next/server";
import Stripe from "stripe";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { processOrderRefund, type OrderRecordForAction } from "@/lib/commerce/refundHandler";
import { blockingIssue } from "@/lib/issues/data";
import { sendOrderRefundedEmail } from "@/lib/email/send";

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

    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json({ error: "Stripe is not configured" }, { status: 500 });
    }

    const body = await request.json().catch(() => ({}));
    const amount = Number(body?.amount);
    const reason = body?.reason ? String(body.reason) : null;
    const restockItems = Array.isArray(body?.restockItems) ? body.restockItems : undefined;
    const idempotencyKey =
      (typeof body?.idempotencyKey === "string" && body.idempotencyKey.trim()) ||
      request.headers.get("idempotency-key")?.trim() ||
      "";
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "Missing idempotencyKey" },
        { status: 400 }
      );
    }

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

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: "2025-02-24.acacia",
    });

    const result = await processOrderRefund({
      supabase: admin,
      stripeClient: stripe,
      order: order as unknown as OrderRecordForAction,
      ownerId: user.id,
      amount,
      reason,
      restockItems,
      idempotencyKey,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    if (!result.duplicate) {
      after(() =>
        sendOrderRefundedEmail({
          admin,
          stripe,
          orderId: id,
          refundAmount: result.refundedAmount,
          refundId: result.refundId,
        })
      );
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Refund failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
