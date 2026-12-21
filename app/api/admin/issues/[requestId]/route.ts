import { after, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { DomainServiceError } from "@/lib/domains/service";
import { issueRpc, issueViews, loadIssue, loadIssueOrder } from "@/lib/issues/data";
import { sendIssueEmail } from "@/lib/issues/emails";
import { approveIssue, cleanText, issueFailure, refuseCode, requestedQuote } from "@/lib/issues/http";
import { fullQuote, UNDECIDED } from "@/lib/issues/rules";
import { isUuid } from "@/lib/products/handle";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { recordStallAudit } from "@/lib/stalls/members";

type Props = { params: Promise<{ requestId: string }> };

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    await requireAdminUser();
    const admin = createAdminClient();
    const { requestId } = await params;
    const issue = isUuid(requestId) ? await loadIssue(admin, requestId) : null;
    if (!issue) return refuseCode("not_found");
    const order = issue.is_stall && UNDECIDED.includes(issue.status) ? await loadIssueOrder(admin, issue.order_id) : null;
    const [view] = await issueViews(admin, [issue], "admin");
    return reply({
      request: view,
      quotes: order ? { requested: requestedQuote(order, issue), full: fullQuote(order), buyerProtectionMinor: Math.max(0, Number(order.buyer_protection_fee_minor || 0)) } : null,
    });
  } catch (err) {
    return err instanceof DomainServiceError ? domainErrorResponse(err) : issueFailure(err);
  }
}

/**
 * Stalls: PixeoCommerce can approve or make a final rejection, because it holds the money.
 * Stores: it can only write to both sides ("advise"); the money sits in the Store's own Stripe account.
 */
export async function POST(request: NextRequest, { params }: Props) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from the admin page.", 403);
    const { user } = await requireAdminUser();
    const admin = createAdminClient();
    const { requestId } = await params;
    const issue = isUuid(requestId) ? await loadIssue(admin, requestId) : null;
    if (!issue) return refuseCode("not_found");

    const body = await readBody(request);
    const { action } = body;
    if (action !== "reply" && action !== "advise" && action !== "reject" && action !== "approve") {
      return refuseCode("action");
    }
    if (!issue.is_stall && (action === "approve" || action === "reject")) {
      return refuse("Only the store owner can decide this one. You can write to both sides.", 403);
    }
    const note = cleanText(body.note);
    if (body.note && !note) return refuse("Messages can be up to 2,000 characters.");

    const audit = (summary: string) =>
      recordStallAudit(admin, {
        storeId: issue.store_id,
        actorUserId: user.id,
        actorEmail: null,
        actorRole: "admin",
        area: "Refunds",
        entityId: issue.id,
        summary: `${summary} on order ${issue.order_id.slice(0, 8)}`,
      });

    if (action === "approve") {
      const approved = await approveIssue(admin, issue, { role: "admin", userId: user.id }, body);
      if ("error" in approved) return approved.error;
      await audit("PixeoCommerce approved a refund request");
      const { result } = approved;
      return reply({ ok: result.state !== "failed", ...result }, result.state === "failed" ? 502 : 200);
    }

    // "all" is the buyer and the seller. Anything unknown is refused, so a private note can never go out by mistake.
    const audience = action === "reply" ? body.audience ?? "all" : "all";
    if (audience !== "all" && audience !== "seller" && audience !== "admin") {
      return refuse("Choose who can read this: everyone, the seller, or only PixeoCommerce.");
    }
    const moved = await issueRpc(admin, "order_issue_transition", {
      p_request: issue.id,
      p_action: action,
      p_role: "admin",
      p_actor: user.id,
      p_note: note,
      p_audience: audience,
    });
    if (!moved.ok) return refuseCode(moved.code);
    if (action === "reject") await audit("PixeoCommerce rejected a refund request");
    after(async () => {
      const opts = { note: note ?? undefined, key: String(Date.now()) };
      if (action === "reject") {
        await sendIssueEmail(admin, issue.id, "rejected", opts);
        await sendIssueEmail(admin, issue.id, "settled", opts);
        return;
      }
      if (audience === "all") await sendIssueEmail(admin, issue.id, "seller_replied", opts);
      if (audience !== "admin") await sendIssueEmail(admin, issue.id, "platform_replied", opts);
    });
    return reply({ ok: true, status: moved.status });
  } catch (err) {
    return err instanceof DomainServiceError ? domainErrorResponse(err) : issueFailure(err);
  }
}
