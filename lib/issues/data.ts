/** Loading, showing and changing refund requests. Server only. Every caller has already proven who is asking. */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ISSUE_ERRORS,
  ISSUE_REASONS,
  NOT_RECOVERED,
  UNDECIDED,
  type IssueOrder,
  type IssuePolicy,
  type IssueReason,
  type IssueStatus,
  type OrderLine,
} from "./rules";

export const EVIDENCE_BUCKET = "order-issue-evidence";
const PHOTO_LINK_SECONDS = 300;

const ORDER_COLUMNS =
  "id, store_id, buyer_user_id, is_stall_order, created_at, status, payment_status, payout_status, fulfilled_at, delivered_at, buyer_confirmed_at, currency, total, subtotal, shipping_cost, tax_minor, buyer_protection_fee_minor, refunded_amount, seller_payout_minor, issue_refunded_minor, issue_seller_deduction_minor, products, release_at, payout_hold_days, shipping_tracked, seller_type_at_purchase, return_days_at_purchase, stripe_payment_intent_id, stripe_transfer_id";

export interface LoadedOrder extends IssueOrder {
  buyer_user_id: string | null;
  status: string;
  payment_status: string;
  payout_status: string | null;
  issue_refunded_minor: number;
  buyer_protection_fee_minor: number | null;
  seller_type_at_purchase: "private" | "trader" | null;
  return_days_at_purchase: number | null;
  stripe_payment_intent_id: string | null;
  stripe_transfer_id: string | null;
}

export interface IssueRow {
  id: string;
  order_id: string;
  store_id: string;
  buyer_user_id: string | null;
  is_stall: boolean;
  status: IssueStatus;
  reason: IssueReason;
  description: string;
  items: OrderLine[] | null;
  requested_minor: number;
  currency: string;
  respond_by: string;
  escalate_until: string | null;
  escalated_at: string | null;
  final: boolean;
  decided_role: "seller" | "admin" | null;
  decided_at: string | null;
  refund_full: boolean | null;
  refund_minor: number | null;
  seller_deduction_minor: number | null;
  refund_attempt: number;
  refund_error: string | null;
  stripe_refund_id: string | null;
  stripe_transfer_reversal_id: string | null;
  resolved_at: string | null;
  evidence_purged_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RpcResult {
  ok: boolean;
  code?: string;
  [key: string]: unknown;
}

/** Runs one of the database functions. A refusal comes back as `code`; a broken database throws. */
export async function issueRpc(admin: SupabaseClient, name: string, args: Record<string, unknown>): Promise<RpcResult> {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data as RpcResult;
}

export const issueError = (code: string | undefined): [string, number] =>
  ISSUE_ERRORS[code ?? ""] ?? ["Something went wrong. Please try again.", 500];

export async function loadIssueOrder(admin: SupabaseClient, orderId: string): Promise<LoadedOrder | null> {
  const { data, error } = await admin.from("orders").select(ORDER_COLUMNS).eq("id", orderId).maybeSingle();
  if (error) throw error;
  return data as unknown as LoadedOrder | null;
}

export async function loadIssue(admin: SupabaseClient, requestId: string): Promise<IssueRow | null> {
  const { data, error } = await admin.from("order_issue_requests").select("*").eq("id", requestId).maybeSingle();
  if (error) throw error;
  return data as IssueRow | null;
}

export async function loadPolicy(admin: SupabaseClient): Promise<IssuePolicy> {
  const { data, error } = await admin.from("order_issue_policy").select("*").eq("id", true).single();
  if (error) throw error;
  return data as IssuePolicy;
}

/** Who sells: a Store, or a stall run by a business or a private person. */
export type SellerKind = "store" | "trader" | "private";

/**
 * Days for a change of mind on something bought today. 0 means not offered: a private stall seller does not have to
 * take those back, but can choose to. New orders keep this number, worked out the same way in the database.
 */
export async function loadReturnDaysToday(admin: SupabaseClient, storeId: string, kind: SellerKind, policy: IssuePolicy): Promise<number> {
  if (kind === "trader") return policy.trader_return_days;
  const { data, error } = await admin.from("store_issue_settings").select("return_days").eq("store_id", storeId).maybeSingle();
  if (error) throw error;
  return Math.max(kind === "store" ? policy.store_return_days : 0, data?.return_days ?? 0);
}

/** Days for a change of mind on this order: what was promised when it was made. */
export async function loadReturnDays(
  admin: SupabaseClient,
  order: Pick<LoadedOrder, "store_id" | "is_stall_order" | "seller_type_at_purchase" | "return_days_at_purchase">,
  policy: IssuePolicy
): Promise<number> {
  if (order.return_days_at_purchase !== null) return order.return_days_at_purchase;
  if (!order.is_stall_order) return loadReturnDaysToday(admin, order.store_id, "store", policy);
  let type = order.seller_type_at_purchase;
  if (!type) {
    const { data, error } = await admin.from("stores").select("seller_type").eq("id", order.store_id).maybeSingle();
    if (error) throw error;
    type = data?.seller_type;
  }
  return loadReturnDaysToday(admin, order.store_id, type === "trader" ? "trader" : "private", policy);
}

/**
 * The request that should hold an order's money still, if any: one waiting for a decision, one with a refund
 * on its way to Stripe, or a "no" the buyer can still take to PixeoCommerce.
 */
export async function blockingIssue(admin: SupabaseClient, orderId: string): Promise<IssueStatus | null> {
  const { data, error } = await admin
    .from("order_issue_requests")
    .select("status, escalate_until")
    .eq("order_id", orderId)
    .eq("final", false);
  if (error) throw error;
  const row = (data ?? []).find(
    (r) => r.status !== "rejected" || (r.escalate_until !== null && Date.parse(r.escalate_until) > Date.now())
  );
  return (row?.status as IssueStatus | undefined) ?? null;
}

type Viewer = "buyer" | "seller" | "admin";
const READS: Record<Viewer, string[]> = { buyer: ["all"], seller: ["all", "seller"], admin: ["all", "seller", "admin"] };

/** What one side may see. Buyers never get internal notes, seller deductions, Stripe details or who exactly answered. */
export async function issueViews(admin: SupabaseClient, rows: IssueRow[], viewer: Viewer) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [events, photos] = await Promise.all([
    admin
      .from("order_issue_events")
      .select("id, request_id, actor_role, kind, to_status, note, audience, created_at")
      .in("request_id", ids)
      .in("audience", READS[viewer])
      .order("created_at", { ascending: true }),
    admin
      .from("order_issue_photos")
      .select("id, request_id, path")
      .in("request_id", ids)
      .not("uploaded_at", "is", null)
      .order("created_at", { ascending: true }),
  ]);
  if (events.error) throw events.error;
  if (photos.error) throw photos.error;

  const links = new Map<string, string>();
  const paths = (photos.data ?? []).map((p) => p.path as string);
  if (paths.length) {
    const signed = await admin.storage.from(EVIDENCE_BUCKET).createSignedUrls(paths, PHOTO_LINK_SECONDS);
    if (signed.error) console.error("[issues] could not sign photo links", signed.error.message);
    for (const s of signed.data ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
  }

  return rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    isStall: r.is_stall,
    status: r.status,
    reason: r.reason,
    reasonLabel: ISSUE_REASONS[r.reason],
    description: r.description,
    items: r.items,
    requestedMinor: r.requested_minor,
    currency: r.currency,
    respondBy: r.respond_by,
    escalateUntil: r.escalate_until,
    escalatedAt: r.escalated_at,
    final: r.final,
    decidedBy: r.decided_role === "admin" ? "PixeoCommerce" : r.decided_role ? "seller" : null,
    refundMinor: r.status === "approved" || r.status === "refunded" ? r.refund_minor : null,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    photosDeletedAt: r.evidence_purged_at,
    photos: (photos.data ?? [])
      .filter((p) => p.request_id === r.id)
      .map((p) => ({ id: p.id as string, url: links.get(p.path as string) ?? null })),
    events: (events.data ?? [])
      .filter((e) => e.request_id === r.id)
      .map((e) => ({
        id: e.id as string,
        from: viewer === "buyer" && e.actor_role === "co_owner" ? "seller" : (e.actor_role as string),
        kind: e.kind as string,
        status: e.to_status as string | null,
        note: e.note as string | null,
        ...(viewer === "buyer" ? {} : { audience: e.audience as string }),
        at: e.created_at as string,
      })),
    can: allowed(r, viewer),
    ...(viewer === "buyer"
      ? {}
      : { sellerDeductionMinor: r.is_stall ? r.seller_deduction_minor : null, refundError: r.refund_error,
          fundsNotRecovered: r.status === "escalated" && Boolean(r.refund_error?.startsWith(NOT_RECOVERED)) }),
  }));
}

/** Which buttons to show. The database checks every one of these again. */
function allowed(r: IssueRow, viewer: Viewer): Record<string, boolean> {
  const undecided = UNDECIDED.includes(r.status);
  const waiting = r.status === "requested" || r.status === "under_review";
  if (viewer === "buyer") {
    const now = Date.now();
    return {
      reply: undecided,
      addPhotos: undecided,
      cancel: undecided || (r.status === "rejected" && !r.final),
      escalate:
        !r.escalated_at &&
        !r.final &&
        ((r.status === "rejected" && r.escalate_until !== null && Date.parse(r.escalate_until) > now) ||
          (waiting && Date.parse(r.respond_by) <= now)),
    };
  }
  if (viewer === "seller") {
    const inTime = !r.is_stall || Date.parse(r.respond_by) > Date.now();
    return { reply: undecided, approve: undecided, reject: (waiting && inTime) || (r.status === "escalated" && !r.is_stall) };
  }
  return {
    reply: undecided,
    approve: undecided && r.is_stall,
    reject: undecided && r.is_stall,
    advise: r.status === "escalated" && !r.is_stall,
  };
}
