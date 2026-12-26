/** Refund request rules: time limits, amounts and wording. Pure, so every number can be tested without a database. */
import { LEGACY_TRACKED_AUTO_RELEASE_DAYS } from "@/lib/stalls/shipping";

export const ISSUE_REASONS = {
  not_received: "Item not received",
  damaged: "Arrived damaged",
  wrong_item: "Wrong item sent",
  not_as_described: "Not as described",
  missing_parts: "Parts missing",
  changed_mind: "Changed my mind",
  other: "Something else",
} as const;
export type IssueReason = keyof typeof ISSUE_REASONS;
export const isIssueReason = (value: unknown): value is IssueReason =>
  typeof value === "string" && Object.hasOwn(ISSUE_REASONS, value);

export type IssueStatus = "requested" | "under_review" | "escalated" | "approved" | "rejected" | "refunded" | "cancelled";
/** Someone still has to decide. */
export const UNDECIDED: IssueStatus[] = ["requested", "under_review", "escalated"];

export interface IssuePolicy {
  trader_return_days: number;
  store_return_days: number;
  delivery_allowance_days: number;
  problem_window_days: number;
  max_age_days: number;
  evidence_retention_days: number;
  max_photos: number;
}

export interface IssueOrder {
  id: string;
  store_id: string;
  is_stall_order: boolean;
  created_at: string;
  fulfilled_at: string | null;
  delivered_at: string | null;
  buyer_confirmed_at: string | null;
  currency: string | null;
  total: number;
  subtotal: number | null;
  shipping_cost: number | null;
  tax_minor: number | null;
  refunded_amount: number | null;
  seller_payout_minor: number | null;
  issue_seller_deduction_minor: number;
  /** For a shipped stall order with a hold: expected delivery day plus payout_hold_days (or legacy 2d if tracked & NULL). */
  release_at: string | null;
  payout_hold_days?: number | null;
  shipping_tracked: boolean | null;
  products: unknown;
}

type DeadlineOrder = Pick<
  IssueOrder,
  "created_at" | "fulfilled_at" | "delivered_at" | "buyer_confirmed_at" | "is_stall_order" | "release_at" | "payout_hold_days" | "shipping_tracked"
>;

// ─── Time limits ────────────────────────────────────────────────────────────

const DAY = 86_400_000;

/** What a Store can choose for a change of mind. */
export const STORE_RETURN_DAYS = [14, 28, 30, 60];

/**
 * The last moment a request for this reason can be opened, or null when the reason is not offered at all.
 * `returnDays` is for a change of mind only (0: the seller does not take those back). Problems with an order
 * always get the platform's own time, whatever the seller chose. The time runs from delivery: the day it was marked
 * delivered, else when the buyer confirmed, else the expected day. Opening earlier than that is always fine.
 */
export function issueDeadline(order: DeadlineOrder, reason: IssueReason, policy: IssuePolicy, returnDays: number): Date | null {
  const days = reason === "changed_mind" ? returnDays : policy.problem_window_days;
  if (days <= 0) return null;
  // On a stall without a payout hold, release_at is the moment of payment and says nothing about delivery.
  const hasShippedRelease =
    order.is_stall_order &&
    Boolean(order.release_at) &&
    Boolean(order.fulfilled_at) &&
    Date.parse(order.release_at!) > Date.parse(order.fulfilled_at!);
  const allowanceExpected = order.fulfilled_at
    ? Date.parse(order.fulfilled_at) + policy.delivery_allowance_days * DAY
    : null;
  const expected = !order.fulfilled_at
    ? null
    : hasShippedRelease && order.shipping_tracked
      ? Date.parse(order.release_at!) - (order.payout_hold_days ?? LEGACY_TRACKED_AUTO_RELEASE_DAYS) * DAY
      : hasShippedRelease && order.payout_hold_days != null
        ? Math.max(Date.parse(order.release_at!) - order.payout_hold_days * DAY, allowanceExpected!)
        : allowanceExpected;
  const arrived = order.delivered_at
    ? Date.parse(order.delivered_at)
    : order.buyer_confirmed_at && reason !== "not_received"
      ? Date.parse(order.buyer_confirmed_at)
      : expected;
  // Not marked as sent: the time after delivery has not started, so only the age of the order counts.
  return new Date(arrived === null ? Date.parse(order.created_at) + policy.max_age_days * DAY : arrived + days * DAY);
}

// ─── Amounts (all in the smallest unit of the currency) ─────────────────────

const minor = (major: number | null | undefined) => Math.round(Number(major || 0) * 100);
/** a * b / c without losing whole pennies on large orders. */
const share = (a: number, b: number, c: number) => (c > 0 ? Number((BigInt(a) * BigInt(b)) / BigInt(c)) : 0);

export interface OrderLine {
  index: number;
  name: string;
  quantity: number;
  /** What the buyer paid for the whole line. */
  valueMinor: number;
}

interface RawLine {
  name?: unknown;
  quantity?: unknown;
  price?: unknown;
  unit_price?: unknown;
  variant_label?: unknown;
}

/** Order lines with what each really cost. Stall lines keep the unit price; Store lines keep the line total after discount. */
export function orderLines(order: IssueOrder): OrderLine[] {
  const raw = (Array.isArray(order.products) ? order.products : []) as RawLine[];
  const lines = raw.map((line, index) => {
    const quantity = Math.max(1, Math.floor(Number(line?.quantity) || 1));
    const price = Math.max(0, minor(Number(line?.price) || 0));
    return {
      index,
      name: `${String(line?.name ?? "Item")}${line?.variant_label ? ` (${line.variant_label})` : ""}`.slice(0, 200),
      quantity,
      valueMinor: !order.is_stall_order && line?.unit_price != null ? price : price * quantity,
    };
  });
  // Lines can never add up to more than the items were sold for.
  const cap = order.is_stall_order ? minor(order.subtotal) : minor(order.total);
  const sum = lines.reduce((t, l) => t + l.valueMinor, 0);
  return sum > cap ? lines.map((l) => ({ ...l, valueMinor: share(l.valueMinor, cap, sum) })) : lines;
}

export interface PickedItem {
  index: number;
  quantity: number;
}

/**
 * The buyer's picks rebuilt from the order itself. `null` means the whole order; `undefined` means the
 * picks do not fit the order. Only index and quantity are read from the browser.
 */
export function pickItems(order: IssueOrder, picked: unknown): OrderLine[] | null | undefined {
  if (picked === null || picked === undefined) return null;
  if (!Array.isArray(picked) || picked.length === 0 || picked.length > 100) return undefined;
  const lines = orderLines(order);
  const out: OrderLine[] = [];
  for (const p of picked as PickedItem[]) {
    const line = Number.isInteger(p?.index) ? lines[p.index] : undefined;
    if (!line || !Number.isInteger(p.quantity) || p.quantity < 1 || p.quantity > line.quantity) return undefined;
    if (out.some((o) => o.index === line.index)) return undefined;
    out.push({ ...line, quantity: p.quantity, valueMinor: share(line.valueMinor, p.quantity, line.quantity) });
  }
  const everything = out.length === lines.length && out.every((o) => o.quantity === lines[o.index].quantity);
  return everything ? null : out;
}

export interface RefundQuote {
  full: boolean;
  /** Goes back to the buyer. */
  refundMinor: number;
  /** Comes out of the stall seller's payout. Always 0 for a Store, whose own Stripe account pays the refund. */
  deductionMinor: number;
}

export const refundableMinor = (order: IssueOrder) => Math.max(0, minor(order.total) - minor(order.refunded_amount));

const payoutLeft = (order: IssueOrder) =>
  Math.max(0, Number(order.seller_payout_minor || 0) - Number(order.issue_seller_deduction_minor || 0));

export function fullQuote(order: IssueOrder): RefundQuote {
  return { full: true, refundMinor: refundableMinor(order), deductionMinor: order.is_stall_order ? payoutLeft(order) : 0 };
}

/**
 * What goes back for some of the items. On a stall that is the item price plus its share of the tax; postage
 * and Buyer Protection only go back with a full refund. Picks that use up the seller's whole payout, or all
 * that is left of the payment, become a full refund.
 */
export function itemsQuote(order: IssueOrder, items: Array<{ valueMinor: number }>): RefundQuote {
  const value = items.reduce((t, i) => t + Math.max(0, Math.round(Number(i.valueMinor) || 0)), 0);
  if (!order.is_stall_order) {
    return value >= refundableMinor(order) ? fullQuote(order) : { full: false, refundMinor: value, deductionMinor: 0 };
  }
  const goods = minor(order.subtotal) + minor(order.shipping_cost);
  const refund = value + share(value, Math.max(0, Number(order.tax_minor || 0)), goods);
  if (value >= payoutLeft(order) || refund >= refundableMinor(order)) return fullQuote(order);
  return { full: false, refundMinor: refund, deductionMinor: value };
}

/** An amount the seller or PixeoCommerce typed in. Null when it is not a valid partial or full refund. */
export function amountQuote(order: IssueOrder, amount: unknown): RefundQuote | null {
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1) return null;
  const left = refundableMinor(order);
  if (amount > left) return null;
  if (amount === left) return fullQuote(order);
  if (!order.is_stall_order) return { full: false, refundMinor: amount, deductionMinor: 0 };
  const goods = minor(order.subtotal) + minor(order.shipping_cost);
  const tax = Math.max(0, Number(order.tax_minor || 0));
  // Rounded up, so the platform never pays a penny of the seller's part.
  const deduction = Math.min(amount, tax > 0 && goods > 0 ? Math.ceil((amount * goods) / (goods + tax)) : amount);
  return deduction < payoutLeft(order) ? { full: false, refundMinor: amount, deductionMinor: deduction } : null;
}

// ─── Wording ────────────────────────────────────────────────────────────────

const PAYOUT_MARK = "Refund request:";
/** Starts every note about a refund that stopped because the seller's payout could not be reversed. */
export const NOT_RECOVERED = "Seller funds not recovered";
/** These notes on an order are internal. This is what the buyer and seller see instead. */
export const publicProblemReason = (reason: string | null | undefined) =>
  reason?.startsWith(PAYOUT_MARK)
    ? "Refund request open"
    : reason?.startsWith(NOT_RECOVERED)
      ? "PixeoCommerce is checking this refund"
      : reason ?? null;

export const ISSUE_ERRORS: Record<string, [string, number]> = {
  not_found: ["We could not find that request.", 404],
  not_paid: ["This order is not paid, or it is already refunded.", 409],
  disputed: ["This payment is being disputed with the bank, so it cannot be refunded here.", 409],
  withdrawal: ["This order already has a return in progress.", 409],
  already_open: ["This order already has an open refund request.", 409],
  closed: ["Refund requests for this order are closed.", 409],
  escalate_instead: ["You already have an answer on this order. You can ask PixeoCommerce to review it.", 409],
  amount: ["That amount is more than can be refunded on this order.", 409],
  note: ["Please add a short message.", 400],
  status: ["This request has moved on. Refresh to see where it is now.", 409],
  store_decides: ["Only the store owner can decide a store refund.", 403],
  escalated_before: ["PixeoCommerce has already reviewed this request.", 409],
  too_early: ["The seller still has time to answer.", 409],
  late: ["The time to answer has passed, so PixeoCommerce decides this one. You can still approve the refund.", 409],
  payout_busy: ["The payout is being sent right now. Try again in a minute.", 409],
  photo_limit: ["You have added the most photos allowed.", 409],
  action: ["That is not possible.", 400],
};
