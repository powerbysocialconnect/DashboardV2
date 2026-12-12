"use client";

import { deliveryDisplayFromEvents } from "@/lib/commerce/deliveryChoice";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Ban, CheckCircle2, Clock, Package, RotateCcw, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FulfillmentBadge } from "@/components/commerce/FulfillmentBadge";
import { FulfillmentPanel } from "@/components/commerce/FulfillmentPanel";
import { RefundBadge } from "@/components/commerce/RefundBadge";
import { canCancelOrder, derivePaymentStatus } from "@/lib/commerce/orderTransitions";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type { Order } from "@/types/database";

interface OrderDetailEvent {
  id: string;
  source: string;
  event_type: string;
  event_status: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

interface OrderDetailItem {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  quantity: number;
  price: number;
  unit_price?: number | null;
  total_price?: number | null;
  products?: { name?: string | null; image_urls?: string[] | null } | null;
  modifiers?: OrderItemModifier[] | null;
}

interface OrderItemModifier {
  label?: string;
  value?: string;
  priceDelta?: number;
}

/** "Monogram: ABC (+£5.00)" lines from an order line's add-on snapshot. */
function modifierLines(mods: unknown, currency: string): string[] {
  if (!Array.isArray(mods)) return [];
  return mods
    .filter((m): m is OrderItemModifier => Boolean(m) && typeof (m as OrderItemModifier).value === "string")
    .map((m) => {
      const delta = Number(m.priceDelta) || 0;
      return `${m.label || "Add-on"}: ${m.value}${delta > 0 ? ` (+${formatCurrency(delta, currency)})` : ""}`;
    });
}

interface OrderDetailResponse {
  order: Order & {
    payment_status?: string | null;
    cancelled_at?: string | null;
    cancel_reason?: string | null;
    status_token?: string | null;
    customers?: { id: string; name: string | null; email: string | null } | null;
    stores?: { id: string; name: string; subdomain: string; currency: string } | null;
    products?: Array<{
      product_id?: string | null;
      variant_id?: string | null;
      name?: string;
      quantity?: number;
      price?: number;
      image?: string | null;
      modifiers?: OrderItemModifier[] | null;
    }>;
    address?: Record<string, unknown> | null;
    customer_note?: string | null;
  };
  items: OrderDetailItem[];
  events: OrderDetailEvent[];
}

const PAYMENT_BADGE_STYLE: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  partially_refunded: "bg-orange-50 text-orange-800 border-orange-200",
  refunded: "bg-slate-100 text-slate-800 border-slate-200",
  failed: "bg-red-50 text-red-800 border-red-200",
};

function formatEventLabel(eventType: string): string {
  const labels: Record<string, string> = {
    "order.created": "Order placed",
    "order.delivery_check": "Check the delivery charge",
    "order.delivery_chosen": "Delivery chosen",
    "payment.succeeded": "Payment succeeded",
    "payment.failed": "Payment failed",
    "order.shipped": "Marked as shipped",
    "order.tracking_updated": "Tracking updated",
    "order.delivered": "Marked as delivered",
    "order.fulfillment_updated": "Fulfilment updated",
    "order.refunded": "Refund issued",
    "order.restocked": "Inventory restocked",
    "order.cancelled": "Order cancelled",
  };
  return labels[eventType] || eventType;
}

export function OrderDetailClient({ initialData }: { initialData?: OrderDetailResponse | null }) {
  const params = useParams<{ id: string }>();
  const orderId = params?.id || initialData?.order?.id || "";

  const [data, setData] = useState<OrderDetailResponse | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundIdempotencyKey, setRefundIdempotencyKey] = useState("");
  const [restockSelection, setRestockSelection] = useState<Record<string, boolean>>({});
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [delivering, setDelivering] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard/orders/${orderId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load order");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!initialData) {
      loadOrder();
    }
  }, [initialData, loadOrder]);

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading order...</div>;
  }

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/orders">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to orders
          </Link>
        </Button>
        <p className="text-sm text-destructive">{error || "Order not found"}</p>
      </div>
    );
  }

  const order = data.order;
  const items = data.items ?? [];
  const events = data.events ?? [];
  const currency = order.currency || order.stores?.currency || "GBP";
  const paymentStatus = derivePaymentStatus(order);
  const fulfillmentStatus = order.fulfillment_status || "unfulfilled";
  const remainingRefundable = Math.max(
    0,
    Math.round((Number(order.total || 0) - Number(order.refunded_amount || 0)) * 100) / 100
  );

  const displayItems =
    items.length > 0
      ? items.map((it, idx) => ({
          key: it.id || String(idx),
          productId: it.product_id,
          variantId: it.variant_id,
          name: it.products?.name || "Item",
          image: it.products?.image_urls?.[0] || null,
          quantity: it.quantity,
          price: Number(it.total_price ?? it.price * it.quantity),
          modifiers: it.modifiers,
        }))
      : (order.products || []).map((it, idx) => ({
          key: `${it.product_id || "snap"}-${idx}`,
          productId: it.product_id ?? null,
          variantId: it.variant_id ?? null,
          name: it.name || "Item",
          image: it.image ?? null,
          quantity: Number(it.quantity || 1),
          price: Number(it.price || 0),
          modifiers: it.modifiers,
        }));

  async function handleMarkDelivered() {
    setDelivering(true);
    try {
      const res = await fetch(`/api/dashboard/orders/${order.id}/fulfillment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fulfillment_status: "delivered" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not mark delivered");
      toast.success("Order marked as delivered");
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setDelivering(false);
    }
  }

  async function handleRefundSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingRefund(true);
    try {
      const restockItems = displayItems
        .filter((it) => restockSelection[it.key])
        .map((it) => ({
          productId: it.productId,
          variantId: it.variantId,
          quantity: it.quantity,
        }));

      const res = await fetch(`/api/dashboard/orders/${order.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(refundAmount),
          reason: refundReason || undefined,
          restockItems,
          idempotencyKey: refundIdempotencyKey || crypto.randomUUID(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Refund failed");
      toast.success(`Refunded ${formatCurrency(json.refundedAmount, currency)}`);
      setRefundOpen(false);
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Refund failed");
    } finally {
      setSubmittingRefund(false);
    }
  }

  async function handleCancelSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingCancel(true);
    try {
      const res = await fetch(`/api/dashboard/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cancel failed");
      toast.success("Order cancelled and restocked");
      setCancelOpen(false);
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setSubmittingCancel(false);
    }
  }

  const delivery = deliveryDisplayFromEvents(events);
  const addr = order.address as Record<string, string | undefined> | null;
  const addressLines = addr
    ? [addr.name, addr.line1, addr.line2, addr.city, addr.state, addr.postal_code, addr.country, addr.phone].filter(
        Boolean
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/dashboard/orders">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Orders
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">
              Order #{order.id.slice(0, 8).toUpperCase()}
            </h1>
            <Badge
              variant="outline"
              className={`capitalize ${PAYMENT_BADGE_STYLE[paymentStatus] || ""}`}
            >
              Payment: {paymentStatus.replace("_", " ")}
            </Badge>
            <FulfillmentBadge status={fulfillmentStatus} />
            {order.refund_status && order.refund_status !== "none" && (
              <RefundBadge
                refundStatus={order.refund_status}
                refundedAmount={order.refunded_amount}
                currency={currency}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Placed {formatDateTime(order.created_at)}
            {order.status_token && order.stores?.subdomain ? (
              <>
                {" · "}
                <a
                  href={`https://${order.stores.subdomain}.pixeocommerce.com/orders/${order.status_token}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Customer status page
                </a>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {fulfillmentStatus === "shipped" && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkDelivered}
              disabled={delivering}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              {delivering ? "Updating..." : "Mark as delivered"}
            </Button>
          )}
          {remainingRefundable > 0 && order.stripe_payment_intent_id && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRefundAmount(remainingRefundable.toFixed(2));
                setRefundIdempotencyKey(crypto.randomUUID());
                setRefundReason("");
                setRestockSelection({});
                setRefundOpen(true);
              }}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Refund
            </Button>
          )}
          {canCancelOrder(fulfillmentStatus) && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setCancelReason("");
                setCancelOpen(true);
              }}
            >
              <Ban className="mr-1.5 h-4 w-4" />
              Cancel order
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4" />
                Items ({displayItems.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="divide-y">
                {displayItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-11 w-11 rounded border object-cover shrink-0"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded border bg-muted shrink-0">
                          <Package className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        {modifierLines(item.modifiers, currency).map((line, i) => (
                          <p key={i} className="break-words text-xs text-muted-foreground">
                            {line}
                          </p>
                        ))}
                        <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
                      </div>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">
                      {formatCurrency(item.price, currency)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 border-t pt-4 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatCurrency(Number(order.subtotal ?? order.total), currency)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span data-delivery-label>{delivery ? delivery.costLabel : "Shipping"}</span>
                  <span>{formatCurrency(Number(order.shipping_cost ?? 0), currency)}</span>
                </div>
                {Number(order.discount_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatCurrency(Number(order.discount_amount), currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(Number(order.total), currency)}</span>
                </div>
                {Number(order.refunded_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Refunded</span>
                    <span>-{formatCurrency(Number(order.refunded_amount), currency)}</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4" />
                Fulfilment & Tracking
              </CardTitle>
            </CardHeader>
            <CardContent>
              <FulfillmentPanel
                order={order}
                apiBasePath="/api/dashboard/orders"
                onUpdated={loadOrder}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4" />
                Order Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events logged yet.</p>
              ) : (
                <ol className="space-y-4">
                  {events.map((ev) => (
                    <li key={ev.id} className="flex items-start justify-between gap-4 border-l-2 pl-3">
                      <div className="space-y-0.5">
                        <p className="text-sm font-medium">{formatEventLabel(ev.event_type)}</p>
                        <p className="text-xs text-muted-foreground">
                          Source: {ev.source}
                          {ev.payload?.tracking_number
                            ? ` · Tracking: ${String(ev.payload.tracking_number)}`
                            : ""}
                          {ev.payload?.refunded_amount
                            ? ` · Refunded: ${formatCurrency(Number(ev.payload.refunded_amount), currency)}`
                            : ""}
                          {ev.payload?.reason ? ` · Reason: ${String(ev.payload.reason)}` : ""}
                          {ev.event_type === "order.delivery_chosen" && typeof ev.payload?.method === "string"
                            ? ` · ${ev.payload.method}${ev.payload.kind === "pickup" ? " (collection)" : ""}${
                                ev.payload.estimate ? `, ${String(ev.payload.estimate)}` : ""
                              }`
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(ev.created_at)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{order.customers?.name || "Guest"}</p>
              {order.customers?.email && (
                <p className="text-muted-foreground break-all">{order.customers.email}</p>
              )}
            </CardContent>
          </Card>

          {order.customer_note && (
            <Card data-order-note>
              <CardHeader>
                <CardTitle className="text-base">Order note</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line break-words text-sm">{order.customer_note}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{delivery?.isPickup ? "Collect in store" : "Shipping Address"}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {delivery?.isPickup && (
                <div className="mb-3 space-y-0.5 border-b pb-3" data-collection>
                  <p className="font-medium text-foreground">The customer will collect this order. Do not post it.</p>
                  {delivery.pickupPlace && <p>{delivery.pickupPlace}</p>}
                  {delivery.estimate && <p>{delivery.estimate}</p>}
                </div>
              )}
              {delivery?.isPickup && addressLines.length > 0 && (
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide">Billing address</p>
              )}
              {addressLines.length > 0 ? (
                addressLines.map((line, i) => <div key={i}>{line}</div>)
              ) : (
                <p>{delivery?.isPickup ? "No billing address recorded." : "No shipping address recorded."}</p>
              )}
            </CardContent>
          </Card>

          {order.cancelled_at && (
            <Card className="border-red-200 bg-red-50/50">
              <CardHeader>
                <CardTitle className="text-base text-red-900">Cancelled</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-red-800">
                <p>Cancelled at {formatDateTime(order.cancelled_at)}</p>
                {order.cancel_reason && <p>Reason: {order.cancel_reason}</p>}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Refund</DialogTitle>
            <DialogDescription>
              Remaining refundable balance: {formatCurrency(remainingRefundable, currency)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRefundSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="refund-amount">Amount ({currency})</Label>
              <Input
                id="refund-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={remainingRefundable}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-reason">Reason (optional)</Label>
              <Textarea
                id="refund-reason"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Customer request, damaged item..."
                rows={2}
              />
            </div>
            {displayItems.length > 0 && (
              <div className="space-y-2">
                <Label>Restock items</Label>
                <div className="space-y-1.5 rounded border p-2.5">
                  {displayItems.map((it) => (
                    <label key={it.key} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(restockSelection[it.key])}
                        onChange={(e) =>
                          setRestockSelection((prev) => ({
                            ...prev,
                            [it.key]: e.target.checked,
                          }))
                        }
                      />
                      <span className="flex-1 truncate">{it.name}</span>
                      <span className="text-xs text-muted-foreground">×{it.quantity}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRefundOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingRefund}>
                {submittingRefund ? "Refunding..." : "Confirm Refund"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Order</DialogTitle>
            <DialogDescription>
              This will issue a full refund of {formatCurrency(remainingRefundable, currency)} (if
              paid) and restock all items.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Cancellation reason (optional)</Label>
              <Textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Customer requested cancellation..."
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
                Keep order
              </Button>
              <Button type="submit" variant="destructive" disabled={submittingCancel}>
                {submittingCancel ? "Cancelling..." : "Cancel & Refund"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
