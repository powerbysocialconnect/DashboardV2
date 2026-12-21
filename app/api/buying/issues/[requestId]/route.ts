import { after, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { issueRpc } from "@/lib/issues/data";
import { sendIssueEmail } from "@/lib/issues/emails";
import { buyerIssue, cleanText, issueFailure, refuseCode, SLOW_DOWN } from "@/lib/issues/http";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { ipLimited, overLimit, readBody, refuse, reply } from "@/lib/stalls/chatHttp";

/** The buyer replies, asks PixeoCommerce to review, or withdraws the request. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ requestId: string }> }) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "issue-write", 30)) {
      return refuse(SLOW_DOWN, 429);
    }
    const found = await buyerIssue(admin, request, (await params).requestId);
    if ("error" in found) return found.error;
    const { who, issue } = found;
    if (await overLimit(admin, `issue-act:${who.userId ?? issue.order_id}`, 20, 3600)) {
      return refuse(SLOW_DOWN, 429);
    }

    const { action, message } = await readBody(request);
    if (action !== "reply" && action !== "escalate" && action !== "cancel") return refuseCode("action");
    const note = cleanText(message);
    if (message && !note) return refuse("Messages can be up to 2,000 characters.");
    const moved = await issueRpc(admin, "order_issue_transition", {
      p_request: issue.id,
      p_action: action,
      p_role: "buyer",
      p_actor: who.userId,
      p_note: note,
      p_by_link: who.link,
    });
    if (!moved.ok) return refuseCode(moved.code);
    const kind = ({ reply: "buyer_replied", escalate: "escalated", cancel: "withdrawn" } as const)[action];
    const opts = { note: note ?? undefined, key: String(Date.now()) };
    after(() => sendIssueEmail(admin, issue.id, kind, opts));
    return reply({ ok: true, status: moved.status });
  } catch (err) {
    return issueFailure(err);
  }
}
