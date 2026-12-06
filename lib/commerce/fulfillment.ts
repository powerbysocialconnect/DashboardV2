import { SupabaseClient } from "@supabase/supabase-js";
import type { FulfillmentStatus, StoreEventSource } from "@/types/database";
import { logStoreEvent } from "./logStoreEvent";
import { buildTrackingUrl } from "./carriers";
import { validateFulfillmentTransition } from "./orderTransitions";

const VALID_FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  "unfulfilled",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
];

interface UpdateFulfillmentInput {
  orderId: string;
  storeId: string;
  fulfillmentStatus: FulfillmentStatus;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippingCarrier?: string | null;
  fulfillmentNotes?: string | null;
  updatedBy: string;
  source: StoreEventSource;
}

export function isValidFulfillmentStatus(
  status: string
): status is FulfillmentStatus {
  return VALID_FULFILLMENT_STATUSES.includes(status as FulfillmentStatus);
}

export class FulfillmentTransitionError extends Error {
  status = 400;
}

/**
 * Update order fulfillment fields with transition guard and automatic carrier tracking URL.
 * Automatically sets fulfilled_at / delivered_at timestamps and logs to store_events.
 */
export async function updateOrderFulfillment(
  supabase: SupabaseClient,
  input: UpdateFulfillmentInput
) {
  if (!isValidFulfillmentStatus(input.fulfillmentStatus)) {
    throw new FulfillmentTransitionError(`Invalid fulfillment status: ${input.fulfillmentStatus}`);
  }

  const { data: previous } = await supabase
    .from("orders")
    .select("fulfillment_status, tracking_number, tracking_url, shipping_carrier")
    .eq("id", input.orderId)
    .eq("store_id", input.storeId)
    .maybeSingle();

  const transition = validateFulfillmentTransition(
    previous?.fulfillment_status,
    input.fulfillmentStatus
  );
  if (!transition.ok) {
    throw new FulfillmentTransitionError(transition.error);
  }

  const resolvedTrackingNumber =
    input.trackingNumber !== undefined ? input.trackingNumber : previous?.tracking_number ?? null;
  const resolvedCarrier =
    input.shippingCarrier !== undefined ? input.shippingCarrier : previous?.shipping_carrier ?? null;
  const resolvedTrackingUrl =
    buildTrackingUrl(resolvedCarrier, resolvedTrackingNumber, input.trackingUrl) ??
    (input.trackingUrl !== undefined ? input.trackingUrl : previous?.tracking_url ?? null);

  const updateData: Record<string, unknown> = {
    fulfillment_status: input.fulfillmentStatus,
    updated_at: new Date().toISOString(),
  };

  if (input.trackingNumber !== undefined) {
    updateData.tracking_number = input.trackingNumber;
  }
  if (resolvedTrackingUrl !== undefined && (input.trackingUrl !== undefined || input.trackingNumber !== undefined || input.shippingCarrier !== undefined)) {
    updateData.tracking_url = resolvedTrackingUrl;
  }
  if (input.shippingCarrier !== undefined) {
    updateData.shipping_carrier = input.shippingCarrier;
  }
  if (input.fulfillmentNotes !== undefined) {
    updateData.fulfillment_notes = input.fulfillmentNotes;
  }

  if (input.fulfillmentStatus === "shipped" && previous?.fulfillment_status !== "shipped") {
    updateData.fulfilled_at = new Date().toISOString();
  }
  if (input.fulfillmentStatus === "delivered" && previous?.fulfillment_status !== "delivered") {
    updateData.delivered_at = new Date().toISOString();
  }

  const becameShipped =
    input.fulfillmentStatus === "shipped" && previous?.fulfillment_status !== "shipped";
  const becameDelivered =
    input.fulfillmentStatus === "delivered" && previous?.fulfillment_status !== "delivered";
  const trackingUpdated =
    input.fulfillmentStatus === "shipped" &&
    previous?.fulfillment_status === "shipped" &&
    ((input.trackingNumber !== undefined && input.trackingNumber !== previous?.tracking_number) ||
      (resolvedTrackingUrl !== undefined && resolvedTrackingUrl !== previous?.tracking_url));

  const { error } = await supabase
    .from("orders")
    .update(updateData)
    .eq("id", input.orderId)
    .eq("store_id", input.storeId);

  if (error) throw error;

  const eventType = becameShipped
    ? "order.shipped"
    : becameDelivered
    ? "order.delivered"
    : trackingUpdated
    ? "order.tracking_updated"
    : "order.fulfillment_updated";

  await logStoreEvent(supabase, {
    store_id: input.storeId,
    order_id: input.orderId,
    source: input.source,
    event_type: eventType as any,
    event_status: "success",
    payload: {
      fulfillment_status: input.fulfillmentStatus,
      tracking_number: resolvedTrackingNumber,
      tracking_url: resolvedTrackingUrl,
      shipping_carrier: resolvedCarrier,
      updated_by: input.updatedBy,
    },
  });

  if (input.source === "admin") {
    const { logStoreAction } = await import("@/lib/admin/logStoreAction");
    await logStoreAction(supabase, {
      store_id: input.storeId,
      performed_by: input.updatedBy,
      action: `fulfillment_${input.fulfillmentStatus}`,
      details: {
        order_id: input.orderId,
        tracking_number: resolvedTrackingNumber,
        shipping_carrier: resolvedCarrier,
      },
    });
  }

  return {
    success: true,
    becameShipped,
    becameDelivered,
    trackingUpdated,
    trackingUrl: resolvedTrackingUrl,
  };
}
