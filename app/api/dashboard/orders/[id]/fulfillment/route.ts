import { NextRequest, NextResponse, after } from "next/server";
import Stripe from "stripe";
import {
  sendOrderDeliveredEmail,
  sendOrderReviewRequestEmail,
  sendOrderShippedEmail,
  sendOrderTrackingUpdatedEmail,
} from "@/lib/email/send";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import {
  FulfillmentTransitionError,
  updateOrderFulfillment,
  isValidFulfillmentStatus,
} from "@/lib/commerce/fulfillment";

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Verify merchant owns this order's store
    const { data: order } = await supabase
      .from("orders")
      .select("store_id, stores!inner(owner_id)")
      .eq("id", params.id)
      .single();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const storeOwner = (order as any).stores?.owner_id;
    if (storeOwner !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const {
      fulfillment_status,
      tracking_number,
      tracking_url,
      shipping_carrier,
      fulfillment_notes,
    } = body;

    if (!fulfillment_status || !isValidFulfillmentStatus(fulfillment_status)) {
      return NextResponse.json(
        {
          error: `Invalid fulfillment_status. Allowed: unfulfilled, processing, shipped, delivered, cancelled, returned`,
        },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    const { becameShipped, becameDelivered, trackingUpdated, trackingUrl } =
      await updateOrderFulfillment(adminClient, {
        orderId: params.id,
        storeId: order.store_id,
        fulfillmentStatus: fulfillment_status,
        trackingNumber: tracking_number,
        trackingUrl: tracking_url,
        shippingCarrier: shipping_carrier,
        fulfillmentNotes: fulfillment_notes,
        updatedBy: user.id,
        source: "dashboard",
      });

    const stripeClient = process.env.STRIPE_SECRET_KEY
      ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-02-24.acacia" })
      : null;

    if (becameShipped) {
      after(async () => {
        await sendOrderShippedEmail({
          admin: adminClient,
          stripe: stripeClient,
          orderId: params.id,
        });
        await sendOrderReviewRequestEmail({
          admin: adminClient,
          orderId: params.id,
        });
      });
    } else if (becameDelivered) {
      after(async () => {
        await sendOrderDeliveredEmail({
          admin: adminClient,
          stripe: stripeClient,
          orderId: params.id,
        });
        await sendOrderReviewRequestEmail({
          admin: adminClient,
          orderId: params.id,
        });
      });
    } else if (trackingUpdated) {
      after(() =>
        sendOrderTrackingUpdatedEmail({
          admin: adminClient,
          stripe: stripeClient,
          orderId: params.id,
        })
      );
    }

    return NextResponse.json({ success: true, tracking_url: trackingUrl });
  } catch (error: unknown) {
    if (error instanceof FulfillmentTransitionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
