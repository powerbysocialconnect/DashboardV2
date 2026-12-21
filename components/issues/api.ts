/** Shapes and calls shared by the buyer, seller and admin refund request screens. Amounts are minor units (pence, cents). */
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";

export type IssueStatus = "requested" | "under_review" | "escalated" | "approved" | "rejected" | "refunded" | "cancelled";

export interface IssueEvent {
  id: string;
  from: "buyer" | "seller" | "admin" | "system" | string;
  kind: string;
  status: string | null;
  note: string | null;
  audience?: string;
  at: string;
}

export interface IssueRequest {
  id: string;
  orderId: string;
  isStall: boolean;
  status: IssueStatus;
  reason: string;
  reasonLabel: string;
  description: string;
  items: Array<{ index: number; name: string; quantity: number; valueMinor?: number }> | null;
  requestedMinor: number;
  currency: string;
  respondBy: string;
  escalateUntil: string | null;
  escalatedAt: string | null;
  final: boolean;
  decidedBy: "seller" | "PixeoCommerce" | null;
  refundMinor: number | null;
  createdAt: string;
  resolvedAt: string | null;
  photosDeletedAt: string | null;
  photos: Array<{ id: string; url: string | null }>;
  events: IssueEvent[];
  can: Partial<Record<"reply" | "approve" | "reject" | "escalate" | "cancel" | "addPhotos" | "advise", boolean>>;
  sellerDeductionMinor?: number | null;
  refundError?: string | null;
  fundsNotRecovered?: boolean;
}

export interface Quotes {
  requested: { full: boolean; refundMinor: number; deductionMinor: number };
  full: { full: boolean; refundMinor: number; deductionMinor: number };
  /** The Buyer Protection fee paid on a stall order. It goes back to the buyer with a full refund. */
  buyerProtectionMinor?: number;
}

export const money = (minor: number, currency: string) => formatStallMoney(minor, currency as StallCurrency);

export const dayTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const dayOnly = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export class IssueFailure extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Calls an issue route. Errors come back as `{error}` ready to show; 502 and 503 get a clearer lead-in. */
export async function issueCall<T = Record<string, unknown>>(
  url: string,
  init: { method?: string; body?: unknown; raw?: Blob; token?: string; signal?: AbortSignal } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.token) headers["x-order-token"] = init.token;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body !== undefined || init.raw ? "POST" : "GET"),
      headers,
      body: init.raw ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
      signal: init.signal,
      cache: "no-store",
    });
  } catch {
    throw new IssueFailure("We could not reach the server. Check your connection and try again.", 0);
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) {
    const fallback =
      res.status === 502
        ? "The refund did not go through. Nothing has been lost, and you can try again."
        : res.status === 503
          ? "We could not check the payment with Stripe, so nothing was refunded. Try again in a moment."
          : res.status === 409
            ? "This request has changed. Refresh to see where it is now."
            : "Something went wrong. Please try again.";
    throw new IssueFailure(json.error || json.message || fallback, res.status);
  }
  return json as T;
}

/** A short label for a request's state, in the words the person looking at it would use. */
export function statusLabel(r: Pick<IssueRequest, "status" | "refundMinor" | "requestedMinor" | "final" | "isStall">, viewer: "buyer" | "seller" | "admin") {
  const part = r.refundMinor !== null && r.refundMinor < r.requestedMinor;
  switch (r.status) {
    case "requested":
      return viewer === "buyer" ? "Waiting for the seller" : "Needs a reply";
    case "under_review":
      return viewer === "buyer" ? "More information asked" : "Waiting for the buyer";
    case "escalated":
      return viewer === "buyer" ? (r.isStall ? "With PixeoCommerce" : "We'll review this") : "Escalated";
    case "approved":
      return part ? "Part refund approved" : "Refund approved";
    case "refunded":
      return part ? "Part refund paid" : "Refunded";
    case "rejected":
      return r.final ? "Declined" : "Declined, can be escalated";
    case "cancelled":
      return "Withdrawn";
  }
}

export const statusTone = (s: IssueStatus): "open" | "good" | "bad" | "mute" =>
  s === "approved" || s === "refunded" ? "good" : s === "rejected" ? "bad" : s === "cancelled" ? "mute" : "open";
