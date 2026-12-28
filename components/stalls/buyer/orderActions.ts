import { buildTrackingUrl } from "@/lib/commerce/carriers";
import { productPath } from "@/lib/products/handle";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { issueDeadline, UNDECIDED, type IssuePolicy, type IssueStatus } from "@/lib/issues/rules";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { shownPayoutStatus } from "@/lib/stalls/openPayouts";
import { buildStorefrontUrl } from "@/lib/stores/routing";
import { orderStatus, shortOrderId, type OrderGroup, type OrderTone } from "./orderStatus";

export interface OrderActionProduct {
  id: string;
  store_id: string;
  handle: string | null;
  status: string | null;
  stock: number | null;
  one_of_one: boolean | null;
  item_type: string | null;
}

export interface OrderActionStore {
  name: string;
  subdomain: string;
  custom_domain?: string | null;
  /** False when the shop front cannot be opened, so nothing links to it. */
  open?: boolean;
  /** False when nothing can be bought there right now. */
  selling?: boolean;
  /** Relative path to the store's contact page or section, when switched on. */
  contactPath?: string | null;
}

export interface OrderIssueSummary {
  id: string;
  order_id: string;
  status: string;
}

export interface OrderForActions {
  id: string;
  store_id: string;
  created_at: string;
  total: number;
  currency: string;
  products: Array<{
    product_id?: string | null;
    name?: string;
    quantity?: number;
    variant_label?: string;
    meta?: string;
    image_url?: string | null;
    image?: string | null;
    digital?: boolean;
  }> | null;
  is_stall_order: boolean;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
  problem_reported_at: string | null;
  withdrawal_status: string | null;
  tracking_number?: string | null;
  shipping_carrier?: string | null;
  fulfilled_at?: string | null;
  delivered_at?: string | null;
  refunded_amount?: number | string | null;
  payout_released_at?: string | null;
  buyer_confirmed_at?: string | null;
  withdrawal_requested_at?: string | null;
  status?: string | null;
  release_at?: string | null;
  payout_hold_days?: number | null;
  shipping_tracked?: boolean | null;
}

export type ProblemActionKind = "view" | "report" | null;

export interface OrderCardButton {
  label: string;
  href: string;
  primary?: boolean;
  external?: boolean;
}

/** At most 3 right-hand action buttons, in exact priority order, with no "View order" fallback. */
export function buildOrderCardButtons(input: {
  id: string;
  status: string;
  canConfirm: boolean;
  trackUrl: string | null;
  messageHref: string | null;
  contactHref?: string | null;
  problemAction: ProblemActionKind;
  problemHref: string | null;
  buyAgainHref: string | null;
}): OrderCardButton[] {
  const buttons: OrderCardButton[] = [];
  if (input.canConfirm) {
    buttons.push({
      label: "Confirm it arrived",
      href: `/buying/orders/${input.id}#arrived`,
      primary: true,
    });
  }
  if (input.status === "Refunded") {
    buttons.push({ label: "View refund", href: `/buying/orders/${input.id}` });
  } else if (input.trackUrl && !input.canConfirm) {
    buttons.push({ label: "Track package", href: input.trackUrl, external: true });
  }
  if (input.messageHref) {
    buttons.push({ label: "Message seller", href: input.messageHref });
  } else if (input.contactHref) {
    buttons.push({ label: "Contact store", href: input.contactHref, external: true });
  }
  if (input.problemAction && input.problemHref) {
    buttons.push({
      label: input.problemAction === "view" ? "View problem" : "Report a problem",
      href: input.problemHref,
    });
  }
  // Once it has been delivered, tracking comes after help with the order.
  if (input.trackUrl && input.canConfirm) {
    buttons.push({ label: "Track package", href: input.trackUrl, external: true });
  }
  if (input.buyAgainHref) {
    buttons.push({ label: "Buy again", href: input.buyAgainHref, external: true });
  }
  return buttons.slice(0, 3);
}

export type DateRangeKey = "all" | "30d" | "90d" | `year:${number}`;

export interface RecentOrderInput {
  id: string;
  created_at: string;
  products: Array<{ name?: string; image_url?: string | null; image?: string | null; digital?: boolean }> | null;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
  lost_dispute_id?: string | null;
  withdrawal_status: string | null;
  status?: string | null;
  store_id: string;
  is_stall_order: boolean;
  buyer_confirmed_at: string | null;
}

export interface RecentOrderCardView {
  id: string;
  title: string;
  imageUrl: string | null;
  digital: boolean;
  statusLabel: string;
  statusTone: OrderTone;
  dateLabel: string;
}

/** Builds up to 3 Recent order cards, each strictly from one order object, sorted newest first. */
export function buildRecentOrderCards(orders: RecentOrderInput[], limit = 3): RecentOrderCardView[] {
  return [...orders]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, limit)
    .map((order) => {
      const first = (order.products ?? [])[0];
      const state = orderStatus({
        paymentStatus: order.payment_status,
        payoutStatus: shownPayoutStatus(order),
        fulfillmentStatus: order.fulfillment_status,
        orderStatus: order.status ?? null,
        withdrawalStatus: order.withdrawal_status,
        noHold: order.is_stall_order && isNoHoldStall(order.store_id),
        buyerConfirmedAt: order.buyer_confirmed_at,
      });
      return {
        id: order.id,
        title: first?.name || "Order",
        imageUrl: first?.image_url ?? first?.image ?? null,
        digital: Boolean(first?.digital),
        statusLabel: state.label,
        statusTone: state.tone,
        dateLabel: formatOrderDate(order.created_at),
      };
    });
}

export function formatShortDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function formatOrderDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Whether a buyer can click "Buy again" for a purchased product. */
export function canBuyAgain(product: OrderActionProduct | null | undefined): boolean {
  if (!product) return false;
  if (product.status !== "active") return false;
  if (product.item_type === "digital") return true;
  return Number(product.stock ?? 0) > 0;
}

export function buildBuyAgainHref(input: {
  product: OrderActionProduct | null | undefined;
  store: OrderActionStore | null | undefined;
  currentHost?: string | null;
}): string | null {
  const { product, store, currentHost } = input;
  if (!store || store.open === false || store.selling === false || !canBuyAgain(product) || !product) return null;
  const base = buildStorefrontUrl({
    subdomain: store.subdomain,
    customDomain: store.custom_domain ?? null,
    currentHost: currentHost ?? null,
  });
  if (!base) return null;
  return `${base}${productPath({ id: product.id, handle: product.handle })}`;
}

export function buildOrderMilestone(order: OrderForActions, statusLabel: string, canConfirm = false): string {
  const cur = String(order.currency || "GBP").toUpperCase() as StallCurrency;
  const refundedMinor = Math.round(Number(order.refunded_amount ?? 0) * 100);
  if (statusLabel === "Refunded") {
    return refundedMinor > 0 ? `${formatStallMoney(refundedMinor, cur)} refunded` : "Order refunded";
  }
  if (statusLabel === "Cancelled") {
    return refundedMinor > 0 ? `Cancelled · ${formatStallMoney(refundedMinor, cur)} refunded` : "Order cancelled";
  }
  if (refundedMinor > 0) {
    return `${formatStallMoney(refundedMinor, cur)} refunded`;
  }
  if (statusLabel === "Return requested") {
    return "Return request open";
  }
  if (statusLabel === "Problem open") {
    return "Problem under review";
  }
  if (statusLabel === "Completed") {
    const doneDay = formatShortDay(order.buyer_confirmed_at || order.payout_released_at);
    return doneDay ? `Completed ${doneDay}` : "Order complete";
  }
  if (statusLabel === "Delivered") {
    const day = formatShortDay(order.delivered_at);
    return [day ? `Delivered ${day}` : "Delivered", canConfirm ? "Awaiting confirmation" : ""].filter(Boolean).join(" · ");
  }
  if (statusLabel === "Posted") {
    const day = formatShortDay(order.fulfilled_at);
    return [day ? `Posted ${day}` : "On its way", order.shipping_carrier || ""].filter(Boolean).join(" · ");
  }
  const paidDay = formatShortDay(order.created_at);
  return paidDay ? `Paid ${paidDay}` : "Preparing order";
}

/** The same limits as the order page: paid, not disputed, and still inside the time to report. */
export function canReportProblem(order: OrderForActions, policy: IssuePolicy, now = Date.now()): boolean {
  if (!["paid", "partially_refunded"].includes(order.payment_status)) return false;
  if (["refunded", "cancelled", "expired"].includes(order.status ?? "") || order.payout_status === "disputed") return false;
  if (Number(order.total) - Number(order.refunded_amount ?? 0) <= 0) return false;
  const until = issueDeadline(
    {
      created_at: order.created_at,
      fulfilled_at: order.fulfilled_at ?? null,
      delivered_at: order.delivered_at ?? null,
      buyer_confirmed_at: order.buyer_confirmed_at ?? null,
      is_stall_order: order.is_stall_order,
      release_at: order.release_at ?? null,
      payout_hold_days: order.payout_hold_days ?? null,
      shipping_tracked: order.shipping_tracked ?? null,
    },
    "other",
    policy,
    0
  );
  return until !== null && until.getTime() > now;
}

export function deriveOrderRowActions(input: {
  order: OrderForActions;
  store?: OrderActionStore | null;
  threadId?: string | null;
  issue?: OrderIssueSummary | null;
  product?: OrderActionProduct | null;
  currentHost?: string | null;
  /** The seller is paid straight away, so a paid-out order can still be confirmed or have a problem. */
  noHold?: boolean;
  policy: IssuePolicy;
}): {
  orderNumber: string;
  status: string;
  tone: OrderTone;
  group: OrderGroup;
  milestone: string;
  canConfirm: boolean;
  trackUrl: string | null;
  messageHref: string | null;
  contactHref: string | null;
  problemAction: ProblemActionKind;
  problemHref: string | null;
  buyAgainHref: string | null;
  storeHref: string | null;
} {
  const { order, store, threadId, issue, product, currentHost, noHold = false, policy } = input;
  const products = order.products ?? [];
  const digital = products.length > 0 && products.every((p) => p.digital);
  const status = orderStatus({
    paymentStatus: order.payment_status,
    payoutStatus: shownPayoutStatus(order),
    fulfillmentStatus: order.fulfillment_status,
    orderStatus: order.status ?? null,
    withdrawalStatus: order.withdrawal_status,
    noHold,
    buyerConfirmedAt: order.buyer_confirmed_at,
  });

  // Opens the order, where the buyer confirms. The server decides again there.
  const canConfirm =
    !digital &&
    status.label === "Delivered" &&
    order.payment_status === "paid" &&
    (order.payout_status === "held" || (noHold && order.payout_status === "released")) &&
    !order.buyer_confirmed_at &&
    !order.problem_reported_at &&
    !order.withdrawal_requested_at &&
    !order.withdrawal_status;

  const trackUrl = order.tracking_number
    ? buildTrackingUrl(order.shipping_carrier ?? null, order.tracking_number)
    : null;

  const storeHref = store && store.open !== false
    ? buildStorefrontUrl({
        subdomain: store.subdomain,
        customDomain: store.custom_domain ?? null,
        currentHost: currentHost ?? null,
      })
    : null;

  const messageHref = order.is_stall_order && threadId ? `/buying/messages/${threadId}` : null;
  const contactHref = !order.is_stall_order && storeHref && store?.contactPath ? `${storeHref}${store.contactPath}` : null;

  const openIssue = Boolean(issue && UNDECIDED.includes(issue.status as IssueStatus));
  const hasIssue =
    Boolean(order.problem_reported_at) ||
    Boolean(order.withdrawal_status) ||
    Boolean(issue && issue.status !== "cancelled");

  let problemAction: ProblemActionKind = null;
  if (hasIssue) {
    problemAction = "view";
  } else if (canReportProblem(order, policy)) {
    problemAction = "report";
  }

  return {
    orderNumber: shortOrderId(order.id),
    status: status.label,
    tone: status.tone,
    // An open request belongs under Problems even when the payout is not paused, as on Store orders.
    group: openIssue ? "problem" : status.group,
    milestone: openIssue ? "Problem under review" : buildOrderMilestone(order, status.label, canConfirm),
    canConfirm,
    trackUrl,
    messageHref,
    contactHref,
    problemAction,
    problemHref: problemAction ? `/buying/orders/${order.id}#issues` : null,
    buyAgainHref: buildBuyAgainHref({ product, store, currentHost }),
    storeHref,
  };
}

export function buildDateRangeOptions(now: Date = new Date()): Array<{ value: DateRangeKey; label: string }> {
  const year = now.getUTCFullYear();
  return [
    { value: "all", label: "All time" },
    { value: "30d", label: "Last 30 days" },
    { value: "90d", label: "Last 3 months" },
    { value: `year:${year}`, label: String(year) },
  ];
}

export function isInDateRange(createdAtIso: string, range: DateRangeKey, now: Date = new Date()): boolean {
  if (range === "all") return true;
  const ts = Date.parse(createdAtIso);
  if (Number.isNaN(ts)) return false;
  const diffMs = now.getTime() - ts;
  if (range === "30d") return diffMs <= 30 * 86_400_000;
  if (range === "90d") return diffMs <= 90 * 86_400_000;
  if (range.startsWith("year:")) {
    const targetYear = Number(range.slice(5));
    return new Date(ts).getUTCFullYear() === targetYear;
  }
  return true;
}

export interface FilterableOrder {
  id: string;
  orderNumber: string;
  title: string;
  sellerName: string;
  group: OrderGroup;
  createdAt: string;
}

export function filterOrders<T extends FilterableOrder>(
  orders: T[],
  input: {
    group: OrderGroup | "all";
    range: DateRangeKey;
    query: string;
    now?: Date;
  }
): T[] {
  const q = input.query.trim().toLowerCase();
  const qNoHash = q.startsWith("#") ? q.slice(1) : q;
  return orders.filter((order) => {
    if (input.group !== "all" && order.group !== input.group) return false;
    if (!isInDateRange(order.createdAt, input.range, input.now)) return false;
    if (!qNoHash) return true;
    return (
      order.title.toLowerCase().includes(qNoHash) ||
      order.sellerName.toLowerCase().includes(qNoHash) ||
      order.orderNumber.toLowerCase().includes(qNoHash) ||
      order.id.toLowerCase().includes(qNoHash)
    );
  });
}
