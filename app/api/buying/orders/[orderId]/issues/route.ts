import { after, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { issueRpc, issueViews, loadPolicy, loadReturnDays, type IssueRow } from "@/lib/issues/data";
import { sendIssueEmail } from "@/lib/issues/emails";
import { buyerOrder, cleanText, issueFailure, refuseCode } from "@/lib/issues/http";
import {
  fullQuote,
  ISSUE_REASONS,
  issueDeadline,
  isIssueReason,
  itemsQuote,
  orderLines,
  pickItems,
  UNDECIDED,
  type IssueReason,
} from "@/lib/issues/rules";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { ipLimited, overLimit, readBody, refuse, reply } from "@/lib/stalls/chatHttp";

type Props = { params: Promise<{ orderId: string }> };
const SLOW_DOWN = "Too many tries. Please wait a while and try again.";

/** The buyer's requests on one of their orders, and what they can still ask for. */
export async function GET(request: NextRequest, { params }: Props) {
  try {
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "issue-read", 120)) return refuse(SLOW_DOWN, 429);
    const found = await buyerOrder(admin, request, (await params).orderId);
    if ("error" in found) return found.error;
    const { order } = found;

    const policy = await loadPolicy(admin);
    const [returnDays, { data, error }] = await Promise.all([
      loadReturnDays(admin, order, policy),
      admin.from("order_issue_requests").select("*").eq("order_id", order.id).order("created_at", { ascending: false }),
    ]);
    if (error) throw error;
    const rows = (data ?? []) as IssueRow[];

    const reasons = (Object.keys(ISSUE_REASONS) as IssueReason[]).flatMap((code) => {
      const until = issueDeadline(order, code, policy, returnDays);
      return until && until.getTime() > Date.now()
        ? [{ code, label: ISSUE_REASONS[code], until: until.toISOString() }]
        : [];
    });
    // The database checks all of this again when a request is sent.
    const settled =
      rows.length >= 3 ||
      rows.some(
        (r) =>
          UNDECIDED.includes(r.status) ||
          r.status === "approved" ||
          (r.status === "rejected" && (!r.final || r.decided_role === "admin"))
      );
    const whole = fullQuote(order).refundMinor;
    const canRequest =
      ["paid", "partially_refunded"].includes(order.payment_status) &&
      !["refunded", "cancelled", "expired"].includes(order.status) &&
      order.payout_status !== "disputed" &&
      whole > 0 &&
      !settled &&
      reasons.length > 0;

    return reply({
      requests: await issueViews(admin, rows, "buyer"),
      canRequest,
      reasons: canRequest ? reasons : [],
      currency: (order.currency || "GBP").toUpperCase(),
      wholeOrderMinor: whole,
      items: canRequest
        ? orderLines(order).map((l) => ({
            index: l.index,
            name: l.name,
            quantity: l.quantity,
            refundMinor: itemsQuote(order, [l]).refundMinor,
          }))
        : [],
      maxPhotos: policy.max_photos,
      photosKeptDays: policy.evidence_retention_days,
    });
  } catch (err) {
    return issueFailure(err);
  }
}

/** Opens a request. Only the reason, the words and the picked lines come from the buyer; the amount never does. */
export async function POST(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "issue-write", 30)) return refuse(SLOW_DOWN, 429);
    const found = await buyerOrder(admin, request, (await params).orderId);
    if ("error" in found) return found.error;
    const { order, buyer } = found;

    const body = await readBody(request);
    if (!isIssueReason(body.reason)) return refuse("Choose what went wrong.");
    const description = cleanText(body.description, 10);
    if (!description) return refuse("Tell the seller what happened, in 10 to 2,000 characters.");
    const items = pickItems(order, body.items);
    if (items === undefined) return refuse("Choose the items again. Something does not match your order.");

    const policy = await loadPolicy(admin);
    const until = issueDeadline(order, body.reason, policy, await loadReturnDays(admin, order, policy));
    if (!until) return refuse("This is a private seller, who does not take items back for a change of mind.", 409);
    if (until.getTime() <= Date.now()) {
      return refuse("The time to ask for a refund for this reason has passed.", 409);
    }
    // Counted last, so a form mistake does not use up a try.
    if (await overLimit(admin, `issue-open:${buyer.userId}`, 5, 3600)) return refuse(SLOW_DOWN, 429);
    const quote = items ? itemsQuote(order, items) : fullQuote(order);
    const opened = await issueRpc(admin, "order_issue_open", {
      p_order: order.id,
      p_buyer: buyer.userId,
      p_reason: body.reason,
      p_description: description,
      p_items: items,
      p_requested_minor: quote.refundMinor,
    });
    if (!opened.ok) return refuseCode(opened.code);
    const id = String(opened.id);
    after(() => sendIssueEmail(admin, id, "opened", { note: description }));
    return reply({ ok: true, id, requestedMinor: quote.refundMinor }, 201);
  } catch (err) {
    return issueFailure(err);
  }
}
