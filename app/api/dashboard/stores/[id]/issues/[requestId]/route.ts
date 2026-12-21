import { after, type NextRequest } from "next/server";
import { issueRpc, issueViews, loadIssueOrder } from "@/lib/issues/data";
import { sendIssueEmail } from "@/lib/issues/emails";
import { approveIssue, cleanText, issueFailure, refuseCode, requestedQuote } from "@/lib/issues/http";
import { fullQuote, UNDECIDED } from "@/lib/issues/rules";
import { sellerIssue } from "@/lib/issues/sellerAccess";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { overLimit, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { recordStallAudit } from "@/lib/stalls/members";

type Props = { params: Promise<{ id: string; requestId: string }> };

/** One request, with what each refund choice would cost. */
export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const { id, requestId } = await params;
    const found = await sellerIssue(id, requestId);
    if ("error" in found) return found.error;
    const { admin, issue, role } = found;
    const order = UNDECIDED.includes(issue.status) ? await loadIssueOrder(admin, issue.order_id) : null;
    const [view] = await issueViews(admin, [issue], "seller");
    return reply({
      request: view,
      canDecide: role === "seller",
      quotes: order ? { requested: requestedQuote(order, issue), full: fullQuote(order), buyerProtectionMinor: Math.max(0, Number(order.buyer_protection_fee_minor || 0)) } : null,
    });
  } catch (err) {
    return issueFailure(err);
  }
}

/** Reply (co-owners too), reject or approve (owner only, because it is the owner's money). */
export async function POST(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your dashboard.", 403);
    const { id, requestId } = await params;
    const found = await sellerIssue(id, requestId);
    if ("error" in found) return found.error;
    const { admin, user, issue, role } = found;
    if (await overLimit(admin, `issue-seller:${user.id}`, 120, 3600)) {
      return refuse("Too many tries. Please wait a while and try again.", 429);
    }

    const body = await readBody(request);
    const { action } = body;
    if (action !== "reply" && action !== "reject" && action !== "approve") return refuseCode("action");
    if (action !== "reply" && role !== "seller") return refuse("Only the owner can approve or reject a refund.", 403);
    const note = cleanText(body.note);
    if (body.note && !note) return refuse("Messages can be up to 2,000 characters.");

    const audit = (summary: string) =>
      issue.is_stall
        ? recordStallAudit(admin, {
            storeId: issue.store_id,
            actorUserId: user.id,
            actorEmail: user.email ?? null,
            actorRole: "owner",
            area: "Refunds",
            entityId: issue.id,
            summary: `${summary} on order ${issue.order_id.slice(0, 8)}`,
          })
        : undefined;

    if (action === "approve") {
      const approved = await approveIssue(admin, issue, { role: "seller", userId: user.id }, body);
      if ("error" in approved) return approved.error;
      await audit("Approved a refund request");
      const { result } = approved;
      return reply({ ok: result.state !== "failed", ...result }, result.state === "failed" ? 502 : 200);
    }

    const internal = action === "reply" && body.audience === "seller";
    const moved = await issueRpc(admin, "order_issue_transition", {
      p_request: issue.id,
      p_action: action,
      p_role: role,
      p_actor: user.id,
      p_note: note,
      p_audience: internal ? "seller" : "all",
    });
    if (!moved.ok) return refuseCode(moved.code);
    if (action === "reject") await audit("Rejected a refund request");
    if (!internal) {
      const opts = { note: note ?? undefined, key: String(Date.now()) };
      after(() => sendIssueEmail(admin, issue.id, action === "reject" ? "rejected" : "seller_replied", opts));
    }
    return reply({ ok: true, status: moved.status });
  } catch (err) {
    return issueFailure(err);
  }
}
