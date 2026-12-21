/** Shared by the refund request API routes: who is asking, what they sent, and how a refusal looks. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isUuid } from "@/lib/products/handle";
import { getStallBuyer, type Buyer } from "@/lib/stalls/buyer";
import { refuse } from "@/lib/stalls/chatHttp";
import { executeIssueRefund } from "./refund";
import { issueError, issueRpc, loadIssue, loadIssueOrder, type IssueRow, type LoadedOrder } from "./data";
import { amountQuote, fullQuote, itemsQuote, type RefundQuote } from "./rules";

export const MAX_TEXT = 2000;

export const refuseCode = (code: string | undefined) => refuse(...issueError(code));

export function issueFailure(err: unknown) {
  console.error("[issues] request failed", err instanceof Error ? err.message : (err as { code?: string })?.code);
  return refuse("Something went wrong. Please try again.", 500);
}

/** Trimmed text without control characters, or null when it is missing, too short or too long. */
export function cleanText(value: unknown, min = 1): string | null {
  if (typeof value !== "string") return null;
   
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  const length = [...text].length;
  return length >= min && length <= MAX_TEXT ? text : null;
}

type Refusal = { error: ReturnType<typeof refuse> };

/** The signed-in, proven buyer and their own order. Someone else's order looks exactly like one that does not exist. */
export async function buyerOrder(
  admin: SupabaseClient,
  request: NextRequest,
  orderId: string
): Promise<Refusal | { buyer: Buyer; order: LoadedOrder }> {
  const order = isUuid(orderId) ? await loadIssueOrder(admin, orderId) : null;
  const buyer = await getStallBuyer(admin, request, order?.store_id ?? null);
  if (!buyer) return { error: refuse("Please sign in to see your orders.", 401) };
  if (!order || order.buyer_user_id !== buyer.userId) return { error: refuse("We could not find that order.", 404) };
  return { buyer, order };
}

export async function buyerIssue(
  admin: SupabaseClient,
  request: NextRequest,
  requestId: string
): Promise<Refusal | { buyer: Buyer; issue: IssueRow }> {
  const issue = isUuid(requestId) ? await loadIssue(admin, requestId) : null;
  const buyer = await getStallBuyer(admin, request, issue?.store_id ?? null);
  if (!buyer) return { error: refuse("Please sign in to see your orders.", 401) };
  if (!issue || issue.buyer_user_id !== buyer.userId) return { error: refuseCode("not_found") };
  return { buyer, issue };
}

export const requestedQuote = (order: LoadedOrder, issue: IssueRow): RefundQuote =>
  issue.items ? itemsQuote(order, issue.items) : fullQuote(order);

/**
 * Approves and sends a refund. `choice` is "requested", "full" or { amountMinor }; the amounts always come
 * from the order. `expectedMinor` is what the person saw on the button: if it changed since, nothing is sent.
 */
export async function approveIssue(
  admin: SupabaseClient,
  issue: IssueRow,
  who: { role: "seller" | "admin"; userId: string },
  body: Record<string, unknown>
): Promise<Refusal | { result: { state: string; refundMinor?: number; message?: string } }> {
  const order = await loadIssueOrder(admin, issue.order_id);
  if (!order) return { error: refuseCode("not_found") };
  const choice = body.refund;
  const quote =
    choice === "requested"
      ? requestedQuote(order, issue)
      : choice === "full"
        ? fullQuote(order)
        : choice && typeof choice === "object"
          ? amountQuote(order, (choice as { amountMinor?: unknown }).amountMinor)
          : undefined;
  if (quote === undefined) return { error: refuse("Choose how much to refund.") };
  if (!quote || quote.refundMinor <= 0) return { error: refuseCode("amount") };
  if (body.expectedMinor !== undefined && body.expectedMinor !== quote.refundMinor) {
    return { error: refuse("The amount has changed. Refresh and check it again.", 409) };
  }
  const reserved = await issueRpc(admin, "order_issue_reserve_refund", {
    p_request: issue.id,
    p_role: who.role,
    p_actor: who.userId,
    p_full: quote.full,
    p_refund_minor: quote.refundMinor,
    p_deduction_minor: quote.deductionMinor,
    p_note: cleanText(body.note),
  });
  if (!reserved.ok) return { error: refuseCode(reserved.code) };
  return { result: await executeIssueRefund(admin, issue.id) };
}
