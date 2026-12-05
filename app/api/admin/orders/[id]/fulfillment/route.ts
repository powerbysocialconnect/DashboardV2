import { NextRequest, NextResponse, after } from "next/server";
import Stripe from "stripe";
import { sendOrderShippedEmail } from "@/lib/email/send";
import { createServerSupabaseClient, createAdminClient } from "@/lib/supabase/server";
import { updateOrderFulfillment, isValidFulfillmentStatus } from "@/lib/commerce/fulfillment";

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

    // Verify admin
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (!profile?.is_admin) {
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

    // Get the order to find the store_id
    const adminClient = createAdminClient();
    const { data: order } = await adminClient
      .from("orders")
      .select("store_id")
      .eq("id", params.id)
      .single();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const { becameShipped } = await updateOrderFulfillment(adminClient, {
      orderId: params.id,
      storeId: order.store_id,
      fulfillmentStatus: fulfillment_status,
      trackingNumber: tracking_number,
      trackingUrl: tracking_url,
      shippingCarrier: shipping_carrier,
      fulfillmentNotes: fulfillment_notes,
      updatedBy: user.id,
      source: "admin",
    });

    if (becameShipped) {
      after(() =>
        sendOrderShippedEmail({
          admin: adminClient,
          stripe: process.env.STRIPE_SECRET_KEY
            ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2025-02-24.acacia" })
            : null,
          orderId: params.id,
        })
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
