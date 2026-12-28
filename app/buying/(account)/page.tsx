import Link from "next/link";
import { headers } from "next/headers";
import { ChevronRight } from "lucide-react";
import { requireBuyer } from "@/lib/stalls/buyer";
import { PAID_ORDER_STATUS_OR } from "@/lib/stalls/buyerShop";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { OrdersEmpty } from "@/components/stalls/buyer/OrdersEmpty";
import { OrdersList, type OrderRowView } from "@/components/stalls/buyer/OrdersList";
import {
  deriveOrderRowActions,
  formatOrderDate,
  type OrderActionProduct,
  type OrderForActions,
  type OrderIssueSummary,
} from "@/components/stalls/buyer/orderActions";
import type { OrderGroup } from "@/components/stalls/buyer/orderStatus";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { loadPolicy } from "@/lib/issues/data";
import { stallNames } from "../stallNames";

export const dynamic = "force-dynamic";

function parseInitialTab(tab: string | string[] | undefined): OrderGroup | "all" {
  const value = Array.isArray(tab) ? tab[0] : tab;
  if (value === "way" || value === "finished" || value === "problem") return value;
  return "all";
}

export default async function BuyingOrdersPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string | string[] }>;
}) {
  const [resolvedParams, reqHeaders, { admin, buyer }] = await Promise.all([
    searchParams ?? Promise.resolve({} as { tab?: string | string[] }),
    headers(),
    requireBuyer("/buying"),
  ]);
  const initialFilter = parseInitialTab(resolvedParams.tab);
  const currentHost = reqHeaders.get("x-forwarded-host") || reqHeaders.get("host");

  const { data, error } = await admin
    .from("orders")
    .select(
      "id, store_id, created_at, total, currency, products, payment_status, fulfillment_status, payout_status, lost_dispute_id, problem_reported_at, withdrawal_status, is_stall_order, tracking_number, shipping_carrier, fulfilled_at, delivered_at, refunded_amount, payout_released_at, buyer_confirmed_at, withdrawal_requested_at, status, release_at, payout_hold_days, shipping_tracked"
    )
    .eq("buyer_user_id", buyer.userId)
    .not("payment_status", "in", "(pending,failed,unpaid)")
    .or(PAID_ORDER_STATUS_OR)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const orders = (data ?? []) as OrderForActions[];
  if (orders.length === 0) return <OrdersEmpty email={buyer.email} />;

  const storeIds = [...new Set(orders.map((o) => o.store_id))];
  const orderIds = orders.map((o) => o.id);
  const productIds = [
    ...new Set(
      orders
        .flatMap((o) => (o.products ?? []).map((p) => p.product_id))
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    ),
  ];

  // One batch query per kind — no N+1.
  const [stalls, threadsRes, issuesRes, productsRes, policy] = await Promise.all([
    stallNames(admin, storeIds),
    storeIds.length
      ? admin
          .from("stall_threads")
          .select("id, store_id, last_message_at")
          .eq("buyer_user_id", buyer.userId)
          .in("store_id", storeIds)
          .order("last_message_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    orderIds.length
      ? admin
          .from("order_issue_requests")
          .select("id, order_id, status, created_at")
          .in("order_id", orderIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    productIds.length
      ? admin
          .from("products")
          .select("id, store_id, handle, status, stock, one_of_one, item_type")
          .in("id", productIds)
      : Promise.resolve({ data: [], error: null }),
    loadPolicy(admin),
  ]);
  if (threadsRes.error) throw threadsRes.error;
  if (issuesRes.error) throw issuesRes.error;
  if (productsRes.error) throw productsRes.error;

  const latestThreadByStore = new Map<string, string>();
  for (const row of (threadsRes.data ?? []) as Array<{ id: string; store_id: string }>) {
    if (!latestThreadByStore.has(row.store_id)) {
      latestThreadByStore.set(row.store_id, row.id);
    }
  }

  const latestIssueByOrder = new Map<string, OrderIssueSummary>();
  for (const row of (issuesRes.data ?? []) as OrderIssueSummary[]) {
    if (!latestIssueByOrder.has(row.order_id)) {
      latestIssueByOrder.set(row.order_id, row);
    }
  }

  const productById = new Map<string, OrderActionProduct>();
  for (const row of (productsRes.data ?? []) as OrderActionProduct[]) {
    productById.set(row.id, row);
  }

  const rows = orders.map((order): OrderRowView => {
    const products = order.products ?? [];
    const [first] = products;
    const count = products.reduce((sum, p) => sum + (Number(p.quantity) || 1), 0);
    const choice = first?.variant_label || first?.meta || (first?.digital ? "Digital download" : "");
    const store = stalls.get(order.store_id) ?? null;
    const firstProduct = first?.product_id ? productById.get(first.product_id) ?? null : null;
    const actions = deriveOrderRowActions({
      order,
      store,
      threadId: order.is_stall_order ? (latestThreadByStore.get(order.store_id) ?? null) : null,
      issue: latestIssueByOrder.get(order.id) ?? null,
      product: firstProduct,
      currentHost,
      noHold: order.is_stall_order && isNoHoldStall(order.store_id),
      policy,
    });
    const sellerKind = order.is_stall_order && !store?.upgraded ? "stall" : "store";
    const sellerName = store?.name || (sellerKind === "stall" ? "Stall" : "Store");

    return {
      id: order.id,
      orderNumber: actions.orderNumber,
      title: `${first?.name || "Order"}${products.length > 1 ? ` + ${products.length - 1} more` : ""}`,
      choice: [choice, count > 1 ? `${count} items` : ""].filter(Boolean).join(" · "),
      sellerName,
      sellerKind,
      sellerHref: actions.storeHref,
      createdAt: order.created_at,
      date: formatOrderDate(order.created_at),
      total: formatStallMoney(
        Math.round(Number(order.total) * 100),
        String(order.currency).toUpperCase() as StallCurrency
      ),
      photos: (products.length ? products : [{} as NonNullable<OrderForActions["products"]>[number]])
        .slice(0, 1)
        .map((p) => ({ src: p.image_url ?? p.image ?? null, digital: Boolean(p.digital) })),
      status: actions.status,
      tone: actions.tone,
      group: actions.group,
      milestone: actions.milestone,
      canConfirm: actions.canConfirm,
      trackUrl: actions.trackUrl,
      messageHref: actions.messageHref,
      contactHref: actions.contactHref,
      problemAction: actions.problemAction,
      problemHref: actions.problemHref,
      buyAgainHref: actions.buyAgainHref,
    };
  });

  return (
    <>
      <nav className="pc-buy-crumb" aria-label="Breadcrumb">
        <Link href="/buying/account">Account</Link>
        <ChevronRight size={12} strokeWidth={2} aria-hidden="true" />
        <span aria-current="page">Orders</span>
      </nav>
      <OrdersList orders={rows} initialFilter={initialFilter} />
    </>
  );
}
