/** Shared by the refund request API routes: who is asking, what they sent, and how a refusal looks. */
import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isUuid } from "@/lib/products/handle";
import { getStallBuyer } from "@/lib/stalls/buyer";
import { overLimit, refuse } from "@/lib/stalls/chatHttp";
import { verifyOrderBuyerToken } from "@/lib/stalls/money";
import { hasOpenDispute } from "./disputes";
import { sendIssueEmail } from "./emails";
import { executeIssueRefund } from "./refund";
import {
  issueError,
  issueRpc,
  loadIssue,
  loadIssueOrder,
  loadPolicy,
  loadReturnDays,
  type IssueRow,
  type LoadedOrder,
} from "./data";
import { amountQuote, fullQuote, isIssueReason, issueDeadline, itemsQuote, pickItems, type RefundQuote } from "./rules";

export const MAX_TEXT = 2000;
export const SLOW_DOWN = "Too many tries. Please wait a while and try again.";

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

/** Who is asking about an order: its signed-in owner, or someone holding its private link, who may have no account. */
export type Asker = { userId: string | null; link: boolean };

const sha = (text: string) => createHash("sha256").update(text).digest();

/**
 * The private link from the order email. A stall keeps only a hash of its link. A stall order also has a
 * status_token its seller can read, so that one is never accepted for a stall.
 */
async function linkOpens(admin: SupabaseClient, order: { id: string; isStall: boolean }, token: string) {
  if (token.length < 16 || token.length > 200) return false;
  if (order.isStall) return verifyOrderBuyerToken(admin, order.id, token);
  const { data, error } = await admin.from("orders").select("status_token").eq("id", order.id).maybeSingle();
  if (error) throw error;
  return Boolean(data?.status_token) && timingSafeEqual(sha(data!.status_token), sha(token));
}

async function whoAsks(
  admin: SupabaseClient,
  request: NextRequest,
  target: { id: string; isStall: boolean; storeId: string; ownerId: string | null } | null
): Promise<Asker | "signed_out" | "not_theirs"> {
  const buyer = await getStallBuyer(admin, request, target?.storeId ?? null);
  if (buyer && target?.ownerId === buyer.userId) return { userId: buyer.userId, link: false };
  const token = request.headers.get("x-order-token");
  if (token && target && (await linkOpens(admin, target, token))) return { userId: null, link: true };
  return buyer || token ? "not_theirs" : "signed_out";
}

const signIn = () => refuse("Please sign in to see your orders.", 401);

/** The buyer's own order. Someone else's order looks exactly like one that does not exist. */
export async function buyerOrder(
  admin: SupabaseClient,
  request: NextRequest,
  orderId: string
): Promise<Refusal | { who: Asker; order: LoadedOrder }> {
  const order = isUuid(orderId) ? await loadIssueOrder(admin, orderId) : null;
  const who = await whoAsks(
    admin,
    request,
    order && { id: order.id, isStall: order.is_stall_order, storeId: order.store_id, ownerId: order.buyer_user_id }
  );
  if (who === "signed_out") return { error: signIn() };
  if (!order || who === "not_theirs") return { error: refuse("We could not find that order.", 404) };
  return { who, order };
}

export async function buyerIssue(
  admin: SupabaseClient,
  request: NextRequest,
  requestId: string
): Promise<Refusal | { who: Asker; issue: IssueRow }> {
  const issue = isUuid(requestId) ? await loadIssue(admin, requestId) : null;
  const who = await whoAsks(
    admin,
    request,
    issue && { id: issue.order_id, isStall: issue.is_stall, storeId: issue.store_id, ownerId: issue.buyer_user_id }
  );
  if (who === "signed_out") return { error: signIn() };
  if (!issue || who === "not_theirs") return { error: refuseCode("not_found") };
  return { who, issue };
}

/** Opens a request. Only the reason, the words and the picked lines come from the buyer; the amount never does. */
export async function openIssue(
  admin: SupabaseClient,
  order: LoadedOrder,
  who: Asker,
  body: { reason?: unknown; description?: unknown; items?: unknown }
): Promise<Refusal | { id: string; requestedMinor: number }> {
  if (!isIssueReason(body.reason)) return { error: refuse("Choose what went wrong.") };
  const description = cleanText(body.description, 10);
  if (!description) return { error: refuse("Tell the seller what happened, in 10 to 2,000 characters.") };
  const items = pickItems(order, body.items);
  if (items === undefined) return { error: refuse("Choose the items again. Something does not match your order.") };

  const policy = await loadPolicy(admin);
  const until = issueDeadline(order, body.reason, policy, await loadReturnDays(admin, order, policy));
  if (!until) {
    return { error: refuse("This is a private seller, who does not take items back for a change of mind.", 409) };
  }
  if (until.getTime() <= Date.now()) {
    return { error: refuse("The time to ask for a refund for this reason has passed.", 409) };
  }
  // Counted last, so a form mistake does not use up a try.
  if (await overLimit(admin, `issue-open:${who.userId ?? order.id}`, 5, 3600)) return { error: refuse(SLOW_DOWN, 429) };
  const quote = items ? itemsQuote(order, items) : fullQuote(order);
  const opened = await issueRpc(admin, "order_issue_open", {
    p_order: order.id,
    p_buyer: who.userId,
    p_reason: body.reason,
    p_description: description,
    p_items: items,
    p_requested_minor: quote.refundMinor,
    p_by_link: who.link,
  });
  if (!opened.ok) return { error: refuseCode(opened.code) };
  const id = String(opened.id);
  after(async () => {
    await sendIssueEmail(admin, id, "opened", { note: description });
    // Also tells the real buyer when somebody else used their order link.
    await sendIssueEmail(admin, id, "received", { note: description });
  });
  return { id, requestedMinor: quote.refundMinor };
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
  let disputed: boolean;
  try {
    disputed = await hasOpenDispute(admin, order);
  } catch (err) {
    console.error("[issues] dispute check failed", issue.id, err instanceof Error ? err.message : "unknown");
    return {
      error: refuse(
        "We could not check this payment with Stripe, so nothing was refunded. Check that Stripe is connected, then try again.",
        503
      ),
    };
  }
  if (disputed) return { error: refuseCode("disputed") };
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
