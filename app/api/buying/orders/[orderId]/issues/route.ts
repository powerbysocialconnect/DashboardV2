import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { issueViews, loadPolicy, loadReturnDays, type IssueRow } from "@/lib/issues/data";
import { buyerOrder, issueFailure, openIssue, SLOW_DOWN } from "@/lib/issues/http";
import {
  fullQuote,
  ISSUE_REASONS,
  issueDeadline,
  itemsQuote,
  orderLines,
  UNDECIDED,
  type IssueReason,
} from "@/lib/issues/rules";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";

type Props = { params: Promise<{ orderId: string }> };

/**
 * The buyer's requests on one of their orders, and what they can still ask for. Signed in, or with the order's
 * private link in the x-order-token header, so the link never ends up in an address or a log.
 */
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

export async function POST(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "issue-write", 30)) return refuse(SLOW_DOWN, 429);
    const found = await buyerOrder(admin, request, (await params).orderId);
    if ("error" in found) return found.error;
    const opened = await openIssue(admin, found.order, found.who, await readBody(request));
    return "error" in opened ? opened.error : reply({ ok: true, ...opened }, 201);
  } catch (err) {
    return issueFailure(err);
  }
}
