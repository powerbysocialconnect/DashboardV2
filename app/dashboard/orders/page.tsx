"use client";

import { useEffect, useState, useCallback } from "react";
import { activeStoreFilter, getActiveStoreTarget } from "@/lib/dashboard/activeStore";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { IssueInbox } from "@/components/issues/IssueInbox";
import { issueCall } from "@/components/issues/api";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import type { Order, OrderItem, Customer } from "@/types/database";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { FulfillmentBadge } from "@/components/commerce/FulfillmentBadge";
import { RefundBadge } from "@/components/commerce/RefundBadge";
import { FulfillmentPanel } from "@/components/commerce/FulfillmentPanel";
import { OrderItemThumb } from "@/components/commerce/OrderItemThumb";
import { ORDER_ITEM_IMAGE_SELECT, pickOrderItemImage } from "@/lib/commerce/orderItemImage";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Package,
} from "lucide-react";

interface OrderRow extends Order {
  customer?: Pick<Customer, "name" | "email"> | null;
  order_items?: { id: string }[];
  products?: any[];
  address?: any;
}

const ORDER_STATUSES = [
  { value: "all", label: "All Statuses" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const STATUS_COLORS: Record<string, string> = {
  paid: "bg-green-100 text-green-800 border-green-200",
  pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
  processing: "bg-blue-100 text-blue-800 border-blue-200",
  shipped: "bg-purple-100 text-purple-800 border-purple-200",
  delivered: "bg-green-100 text-green-800 border-green-200",
  cancelled: "bg-red-100 text-red-800 border-red-200",
};

const PAGE_SIZE = 15;

export default function OrdersPage() {
  const supabase = createClient();
  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeCurrency, setStoreCurrency] = useState("USD");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [shipForm, setShipForm] = useState<{
    orderId: string;
    trackingNumber: string;
    trackingUrl: string;
  } | null>(null);
  const [shipError, setShipError] = useState("");
  // An admin reads a client's orders; only the store owner can change them.
  const [viewOnly, setViewOnly] = useState(false);
  const [tab, setTab] = useState<"orders" | "requests">("orders");
  const [openRequests, setOpenRequests] = useState(0);

  useEffect(() => {
    if (!storeId) return;
    issueCall<{ requests: unknown[] }>(`/api/dashboard/stores/${storeId}/issues?open=1`)
      .then((j) => setOpenRequests(j.requests.length))
      .catch(() => setOpenRequests(0));
  }, [storeId, tab]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setViewOnly((await getActiveStoreTarget()).mode === "admin");
      const { data } = await supabase
        .from("stores")
        .select("id, currency")
        .eq(...(await activeStoreFilter(user.id)))
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      if (data) {
        setStoreId(data.id);
        setStoreCurrency(data.currency || "USD");
      }
    }
    init();
  }, [supabase]);

  const fetchOrders = useCallback(async () => {
    if (!storeId) return;
    setLoading(true);
    try {
      let query = supabase
        .from("orders")
        .select(
          "*, customers!customer_id(name, email), order_items(id)",
          { count: "exact" }
        )
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      if (search.trim()) {
        const term = search.trim();
        query = query.or(
          `name.ilike.%${term}%,email.ilike.%${term}%`,
          { referencedTable: "customers" }
        );
      }

      const { data, count, error } = await query;
      if (error) throw error;

      const rows: OrderRow[] = (data || []).map(
        (row: Record<string, unknown>) => {
          const customer = row.customers as OrderRow["customer"];
          const items = row.order_items as OrderRow["order_items"];
          return {
            ...(row as unknown as Order),
            customer,
            order_items: items,
          };
        }
      );

      setOrders(rows);
      setTotalCount(count || 0);
    } catch (err) {
      console.error("Failed to fetch orders:", err);
    } finally {
      setLoading(false);
    }
  }, [supabase, storeId, page, statusFilter, search]);

  useEffect(() => {
    if (storeId) fetchOrders();
  }, [storeId, fetchOrders]);

  useEffect(() => {
    setPage(0);
  }, [search, statusFilter]);

  async function openOrderDetail(order: OrderRow) {
    setSelectedOrder(order);
    setDetailLoading(true);
    try {
      const { data } = await supabase
        .from("order_items")
        .select(ORDER_ITEM_IMAGE_SELECT)
        .eq("order_id", order.id);
      setOrderItems((data as OrderItem[]) || []);
    } catch (err) {
      console.error("Failed to load order items:", err);
    } finally {
      setDetailLoading(false);
    }
  }

  function changeOrderStatus(order: OrderRow, newStatus: string) {
    // Shipping emails the customer once, so ask for tracking before it goes out.
    if (newStatus === "shipped" && order.fulfillment_status !== "shipped") {
      setShipForm({
        orderId: order.id,
        trackingNumber: order.tracking_number || "",
        trackingUrl: order.tracking_url || "",
      });
      setShipError("");
      return;
    }
    updateOrderStatus(order.id, newStatus);
  }

  async function confirmShipped(event: React.FormEvent) {
    event.preventDefault();
    if (!shipForm || updatingStatus) return;
    setShipError("");
    const trackingUrl = shipForm.trackingUrl.trim();
    if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
      setShipError("The tracking link must start with https:// or http://");
      return;
    }
    const saved = await updateOrderStatus(shipForm.orderId, "shipped", {
      fulfillment_status: "shipped",
      tracking_number: shipForm.trackingNumber.trim() || undefined,
      tracking_url: trackingUrl || undefined,
    });
    if (saved) setShipForm(null);
    else setShipError("Could not mark the order shipped. Please try again.");
  }

  async function updateOrderStatus(
    orderId: string,
    newStatus: string,
    shipment?: { fulfillment_status: "shipped"; tracking_number?: string; tracking_url?: string }
  ) {
    setUpdatingStatus(true);
    try {
      if (newStatus === "cancelled") {
        const res = await fetch(`/api/dashboard/orders/${orderId}/cancel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!res.ok) throw new Error("Could not cancel order");
      } else {
        const payload = shipment || { fulfillment_status: newStatus };
        const res = await fetch(`/api/dashboard/orders/${orderId}/fulfillment`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("Could not update fulfilment");
      }

      const nextFulfillment = (shipment?.fulfillment_status || newStatus) as OrderRow["fulfillment_status"];
      setSelectedOrder((prev) =>
        prev ? { ...prev, ...shipment, fulfillment_status: nextFulfillment } : null
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, ...shipment, fulfillment_status: nextFulfillment } : o
        )
      );
      return true;
    } catch (err) {
      console.error("Failed to update status:", err);
      return false;
    } finally {
      setUpdatingStatus(false);
    }
  }

  function truncateUUID(id: string) {
    return id.slice(0, 8) + "...";
  }

  function customerName(order: OrderRow) {
    if (!order.customer) return "Guest";
    return order.customer.name || order.customer.email || "Guest";
  }

  function renderAddress(order: OrderRow) {
    const address = order.shipping_address || order.address;
    if (!address) return <span className="text-muted-foreground">N/A</span>;
    
    // Address can be a string (legacy) or an object
    if (typeof address === 'string') {
      try {
        const parsed = JSON.parse(address);
        const parts = [parsed.line1, parsed.city, parsed.state, parsed.postal_code, parsed.country].filter(Boolean);
        return <span className="text-sm">{parts.join(", ") || address}</span>;
      } catch (e) {
        return <span className="text-sm">{address}</span>;
      }
    }

    const parts = [
      address.line1,
      address.line2,
      address.city,
      address.state,
      address.postal_code,
      address.country,
    ].filter(Boolean);
    return (
      <span className="text-sm">{parts.join(", ") || "No address data"}</span>
    );
  }

  const tabs = (
    <div className="flex gap-2" role="tablist" aria-label="Orders and requests">
      <Button type="button" role="tab" aria-selected={tab === "orders"} variant={tab === "orders" ? "default" : "outline"} onClick={() => setTab("orders")}>
        Orders
      </Button>
      <Button type="button" role="tab" aria-selected={tab === "requests"} variant={tab === "requests" ? "default" : "outline"} onClick={() => setTab("requests")}>
        Refund requests{openRequests ? ` (${openRequests})` : ""}
      </Button>
    </div>
  );

  if (tab === "requests") {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Orders</h1>
          <p className="text-muted-foreground">Problems and refund requests from your customers</p>
        </div>
        {tabs}
        <Card>
          <CardContent className="pt-6">
            {storeId ? <IssueInbox role="seller" base={`/api/dashboard/stores/${storeId}/issues`} /> : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Orders</h1>
        <p className="text-muted-foreground">
          View and manage your store orders
        </p>
      </div>
      {tabs}

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by customer email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                {ORDER_STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {totalCount} order{totalCount !== 1 ? "s" : ""}
            </CardTitle>
            <Badge variant="outline">
              Page {page + 1} of {totalPages}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading && orders.length === 0 ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShoppingCart className="mb-4 h-12 w-12 text-muted-foreground/50" />
              <p className="text-lg font-medium text-muted-foreground">
                No orders found
              </p>
              <p className="text-sm text-muted-foreground">
                Orders will appear here when customers make purchases
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Fulfilment</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-center">Items</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((order) => (
                      <TableRow
                        key={order.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => openOrderDetail(order)}
                      >
                        <TableCell>
                          <Link
                            href={`/dashboard/orders/${order.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-block"
                          >
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs underline-offset-2 hover:underline">
                              {truncateUUID(order.id)}
                            </code>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="max-w-[14rem] break-words">
                            <p className="text-sm font-medium">
                              {customerName(order)}
                            </p>
                            {order.customer?.email && (
                              <p className="text-xs text-muted-foreground">
                                {order.customer.email}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[order.status] || "bg-gray-100 text-gray-800 border-gray-200"}`}
                          >
                            {order.status}
                          </span>
                          {order.refund_status && order.refund_status !== "none" && (
                            <RefundBadge refundStatus={order.refund_status} />
                          )}
                        </TableCell>
                        <TableCell>
                          <FulfillmentBadge status={order.fulfillment_status} showIcon={false} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(order.total, order.currency || storeCurrency)}
                        </TableCell>
                        <TableCell className="text-center">
                          {order.order_items?.length || (Array.isArray(order.products) ? order.products.length : 0)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(order.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
                <p className="text-sm text-muted-foreground">
                  Showing {page * PAGE_SIZE + 1}–
                  {Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={page === 0}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPage((p) => Math.min(totalPages - 1, p + 1))
                    }
                    disabled={page >= totalPages - 1}
                  >
                    Next
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!selectedOrder}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null);
        }}
      >
        {selectedOrder && (
          <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl grid-cols-1 overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center justify-between gap-2 pr-6">
                <DialogTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Order {truncateUUID(selectedOrder.id)}
                </DialogTitle>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/dashboard/orders/${selectedOrder.id}`}>
                    Open Full Order
                  </Link>
                </Button>
              </div>
              <DialogDescription>
                Placed on {formatDateTime(selectedOrder.created_at)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Status
                  </p>
                  <span
                    className={`mt-1 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_COLORS[selectedOrder.status] || "bg-gray-100 text-gray-800"}`}
                  >
                    {selectedOrder.status}
                  </span>
                </div>
                {!viewOnly && <div className="flex items-center gap-2">
                  <Select
                    value={selectedOrder.status}
                    onValueChange={(val) => changeOrderStatus(selectedOrder, val)}
                    disabled={updatingStatus}
                  >
                    <SelectTrigger className="w-[160px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORDER_STATUSES.filter((s) => s.value !== "all").map(
                        (s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                </div>}
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="min-w-0 break-words">
                  <p className="font-medium text-muted-foreground">Customer</p>
                  <p>{customerName(selectedOrder)}</p>
                  {selectedOrder.customer?.email && (
                    <p className="text-muted-foreground">
                      {selectedOrder.customer.email}
                    </p>
                  )}
                </div>
                <div>
                  <p className="font-medium text-muted-foreground">
                    Order Total
                  </p>
                  <p className="text-lg font-semibold">
                    {formatCurrency(
                      selectedOrder.total,
                      selectedOrder.currency || storeCurrency
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div>
                  <p className="font-medium text-muted-foreground">Subtotal</p>
                  <p>{formatCurrency(selectedOrder.subtotal, selectedOrder.currency || storeCurrency)}</p>
                </div>
                <div>
                  <p className="font-medium text-muted-foreground">Tax</p>
                  <p>{formatCurrency(selectedOrder.tax, selectedOrder.currency || storeCurrency)}</p>
                </div>
                <div>
                  <p className="font-medium text-muted-foreground">Shipping</p>
                  <p>{formatCurrency(selectedOrder.shipping_cost, selectedOrder.currency || storeCurrency)}</p>
                </div>
                <div>
                  <p className="font-medium text-muted-foreground">Discount</p>
                  <p>-{formatCurrency(selectedOrder.discount_amount, selectedOrder.currency || storeCurrency)}</p>
                </div>
              </div>

              <Separator />

              <div>
                <p className="mb-3 text-sm font-medium">Order Items</p>
                {detailLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : (orderItems.length === 0 && (!selectedOrder.products || selectedOrder.products.length === 0)) ? (
                  <p className="text-sm text-muted-foreground italic">
                    No items found
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(orderItems.length > 0 ? orderItems : (selectedOrder.products || [])).map((item: any, idx: number) => (
                      <div
                        key={item.id || idx}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <OrderItemThumb
                            src={pickOrderItemImage(item) || item.image || null}
                            alt={item.name || item.products?.name || "Product"}
                          />
                          <div className="min-w-0 break-words">
                            <p className="text-sm font-bold">
                              {item.name || (item.products?.name) || `Product #${(item.product_id || "").slice(0, 5)}`}
                              <span className="ml-2 rounded-md border bg-white px-1.5 py-0.5 align-middle text-[11px] font-bold">
                                Qty {item.quantity}
                              </span>
                            </p>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                              {formatCurrency(item.unit_price || item.price || 0, selectedOrder.currency || storeCurrency)} each
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold">
                            {formatCurrency((item.total_price || (item.price * item.quantity) || 0), selectedOrder.currency || storeCurrency)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              <div className="grid grid-cols-1 gap-4 break-words sm:grid-cols-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">
                    Shipping Address
                  </h4>
                  {renderAddress(selectedOrder)}
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">
                    Billing Address
                  </h4>
                  {selectedOrder.billing_address ? renderAddress({ address: selectedOrder.billing_address } as any) : "N/A"}
                </div>
              </div>

              {selectedOrder.customer_note && (
                <>
                  <Separator />
                  <div>
                    <p className="mb-1 text-sm font-medium text-muted-foreground">
                      Order note
                    </p>
                    <p className="whitespace-pre-line break-words text-sm">{selectedOrder.customer_note}</p>
                  </div>
                </>
              )}

              <Separator />

              <FulfillmentPanel
                key={`${selectedOrder.id}-${selectedOrder.fulfillment_status}-${selectedOrder.tracking_number}-${selectedOrder.tracking_url}`}
                order={selectedOrder as Order}
                apiBasePath="/api/dashboard/orders"
                viewOnly={viewOnly}
                onUpdated={() => {
                  fetchOrders();
                  setSelectedOrder(null);
                }}
              />
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={!!shipForm} onOpenChange={(open) => !open && !updatingStatus && setShipForm(null)}>
        {shipForm && (
          <DialogContent className="w-[calc(100%-2rem)] max-w-md">
            <DialogHeader>
              <DialogTitle>Mark order as shipped</DialogTitle>
              <DialogDescription>
                The customer gets one shipping email now. Add tracking first if you have it.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={confirmShipped} className="space-y-3">
              <label className="block space-y-1 text-sm">
                <span>Tracking number (optional)</span>
                <Input
                  value={shipForm.trackingNumber}
                  onChange={(e) => setShipForm({ ...shipForm, trackingNumber: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span>Tracking link (optional)</span>
                <Input
                  type="url"
                  placeholder="https://"
                  value={shipForm.trackingUrl}
                  onChange={(e) => setShipForm({ ...shipForm, trackingUrl: e.target.value })}
                />
              </label>
              {shipError && <p role="alert" className="text-sm text-red-600">{shipError}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={updatingStatus} onClick={() => setShipForm(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={updatingStatus}>
                  {updatingStatus ? "Saving…" : "Mark shipped & email customer"}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
