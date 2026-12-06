import type { SupabaseClient } from "@supabase/supabase-js";

export interface PublicOrderStatusData {
  id: string;
  orderNumber: string;
  createdAt: string;
  currency: string;
  subtotal: number | null;
  shippingCost: number;
  discountAmount: number;
  total: number;
  refundedAmount: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  shippingCarrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  fulfilledAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  maskedAddress: string[];
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    image: string | null;
  }>;
}

export function maskShippingAddress(
  address: Record<string, unknown> | null | undefined
): string[] {
  if (!address || typeof address !== "object") return [];
  const city = typeof address.city === "string" ? address.city.trim() : "";
  const state = typeof address.state === "string" ? address.state.trim() : "";
  const postal = typeof address.postal_code === "string" ? address.postal_code.trim() : "";
  const country = typeof address.country === "string" ? address.country.trim() : "";

  const maskedPostal = postal
    ? `${postal.slice(0, Math.min(3, postal.length))}•••`
    : "";

  return [
    [city, state].filter(Boolean).join(", "),
    [maskedPostal, country].filter(Boolean).join(" · "),
  ].filter(Boolean);
}

export async function loadOrderStatusByToken(
  adminClient: SupabaseClient,
  storeId: string,
  token: string
): Promise<PublicOrderStatusData | null> {
  const cleanToken = token.trim();
  if (!cleanToken || cleanToken.length < 16) return null;

  const { data: order, error } = await adminClient
    .from("orders")
    .select(
      "id, store_id, status, payment_status, fulfillment_status, total, subtotal, shipping_cost, discount_amount, refunded_amount, refund_status, shipping_carrier, tracking_number, tracking_url, fulfilled_at, delivered_at, cancelled_at, products, address, currency, created_at"
    )
    .eq("store_id", storeId)
    .eq("status_token", cleanToken)
    .maybeSingle();

  if (error || !order) return null;

  const snapshot = Array.isArray(order.products) ? order.products : [];
  const items = snapshot.map((p: Record<string, unknown>) => ({
    name: typeof p.name === "string" ? p.name : "Item",
    quantity: Number(p.quantity || 1),
    price: Number(p.price || 0),
    image: typeof p.image === "string" ? p.image : null,
  }));

  const paymentStatus =
    order.payment_status ||
    (order.refund_status === "full"
      ? "refunded"
      : order.refund_status === "partial"
      ? "partially_refunded"
      : order.status === "failed"
      ? "failed"
      : "paid");

  return {
    id: order.id,
    orderNumber: `#${String(order.id).slice(0, 8).toUpperCase()}`,
    createdAt: order.created_at,
    currency: order.currency || "GBP",
    subtotal: order.subtotal != null ? Number(order.subtotal) : null,
    shippingCost: Number(order.shipping_cost ?? 0),
    discountAmount: Number(order.discount_amount ?? 0),
    total: Number(order.total ?? 0),
    refundedAmount: Number(order.refunded_amount ?? 0),
    paymentStatus,
    fulfillmentStatus: order.fulfillment_status || "unfulfilled",
    shippingCarrier: order.shipping_carrier ?? null,
    trackingNumber: order.tracking_number ?? null,
    trackingUrl: order.tracking_url ?? null,
    fulfilledAt: order.fulfilled_at ?? null,
    deliveredAt: order.delivered_at ?? null,
    cancelledAt: order.cancelled_at ?? null,
    maskedAddress: maskShippingAddress(order.address as Record<string, unknown> | null),
    items,
  };
}
