"use client";

import { OwnerThumb } from "./OwnerThumb";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";

/** The fields of an order the owner dashboard reads (from /stall-orders). */
export interface StallOrder {
  id: string;
  created_at: string;
  status: string;
  payment_status: string;
  fulfillment_status: string | null;
  total: number;
  subtotal: number;
  shipping_cost: number;
  currency: StallCurrency;
  products: Array<{
    product_id?: string;
    name: string;
    quantity: number;
    price: number;
    image_url?: string | null;
    digital?: boolean;
    meta?: string;
  }>;
  address: { name?: string; line1?: string; city?: string; postal_code?: string; country?: string } | null;
  tracking_number: string | null;
  shipping_carrier: string | null;
  shipping_service_name: string | null;
  shipping_tracked: boolean;
  seller_payout_minor: number;
  buyer_protection_fee_minor: number;
  payout_status: string | null;
  release_at: string | null;
  buyer_confirmed_at?: string | null;
  problem_reason: string | null;
  withdrawal_status: string | null;
  withdrawal_reason: string | null;
  problem_reported_at?: string | null;
  buyer_id?: string | null;
}

export type OrderStage = "to-ship" | "shipped" | "delivered" | "other";

type Staged = Pick<StallOrder, "payment_status" | "fulfillment_status"> & { payout_status?: string | null };

/** The bank returned the money before anything was posted, so there is nothing left to send. */
const notToBePosted = (o: Staged) => o.payout_status === "dispute_lost" && o.fulfillment_status === "unfulfilled";

export function orderStage(o: Staged): OrderStage {
  if (notToBePosted(o)) return "other";
  if (o.payment_status === "paid" && o.fulfillment_status === "unfulfilled") return "to-ship";
  if (o.fulfillment_status === "shipped") return "shipped";
  if (o.fulfillment_status === "delivered") return "delivered";
  return "other";
}

const STAGE_LABEL: Record<OrderStage, string> = {
  "to-ship": "To ship",
  shipped: "Shipped",
  delivered: "Delivered",
  other: "Pending",
};

export const orderRef = (o: Pick<StallOrder, "id">) => `#${o.id.slice(0, 8).toUpperCase()}`;

export function orderTitle(o: Pick<StallOrder, "products">): string {
  const lines = Array.isArray(o.products) ? o.products : [];
  if (lines.length === 0) return "Order";
  return lines.length > 1 ? `${lines[0].name} +${lines.length - 1} more` : lines[0].name;
}

export const orderImage = (o: Pick<StallOrder, "products">): string | null =>
  (Array.isArray(o.products) ? o.products.find((p) => p.image_url)?.image_url : null) ?? null;

export const orderBuyer = (o: Pick<StallOrder, "address">): string => o.address?.name || "Guest buyer";

export const orderDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const orderTotal = (o: Pick<StallOrder, "total" | "currency">) =>
  formatStallMoney(Math.round(Number(o.total) * 100), o.currency || "GBP");

export function OrderThumb({ order }: { order: Pick<StallOrder, "products"> }) {
  return <OwnerThumb src={orderImage(order)} />;
}

export function StageTag({ order }: { order: Staged }) {
  const stage = orderStage(order);
  return (
    <span className={`pc-owner-tag is-${stage}`}>
      <i aria-hidden="true" />
      {notToBePosted(order) ? "Not posted" : STAGE_LABEL[stage]}
    </span>
  );
}

const PAYOUT_LABEL: Record<string, string> = { held: "Held", released: "Released", frozen: "Frozen", refunded: "Refunded", dispute_lost: "Lost dispute" };

/** On a stall without a payout hold, a payout that has not gone out yet is on its way, not held. */
export const payoutSending = (status: string | null, noHold?: boolean) => Boolean(noHold) && (status === "held" || status === "releasing");

export function PayoutTag({ status, prefix, noHold }: { status: string | null; prefix?: string; noHold?: boolean }) {
  if (!status) return null;
  const label = payoutSending(status, noHold) ? "Sending" : PAYOUT_LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span className={`pc-owner-tag is-payout-${status}`}>
      <i aria-hidden="true" />
      {prefix && status !== "dispute_lost" ? `${prefix} ${label.toLowerCase()}` : label}
    </span>
  );
}
