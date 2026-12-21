import { after, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { DomainServiceError } from "@/lib/domains/service";
import { issueViews, type IssueRow } from "@/lib/issues/data";
import { sendIssueEmail } from "@/lib/issues/emails";
import { issueFailure } from "@/lib/issues/http";
import { escalateOverdue } from "@/lib/issues/maintenance";
import { reply } from "@/lib/stalls/chatHttp";

const PAGE = 50;
const STATUSES = ["requested", "under_review", "escalated", "approved", "refunded", "rejected", "cancelled"];

/** The daily job alone could show a request a day late, so the 48 hours are also checked here. Never breaks the list. */
async function bringUpToDate(admin: ReturnType<typeof createAdminClient>) {
  const moved: string[] = [];
  try {
    await escalateOverdue(admin, Date.now() + 4000, (id) => moved.push(id));
  } catch (err) {
    console.error("[issues] could not check overdue requests", err instanceof Error ? err.message : "unknown");
  }
  if (moved.length) after(() => Promise.all(moved.map((id) => sendIssueEmail(admin, id, "escalated"))));
}

/** Refund requests across PixeoCommerce, the escalated ones by default. */
export async function GET(request: NextRequest) {
  try {
    await requireAdminUser();
    const admin = createAdminClient();
    const query = request.nextUrl.searchParams;
    const wanted = query.get("status") ?? "escalated";
    const page = Math.max(0, Math.min(1000, Math.floor(Number(query.get("page")) || 0)));
    if (page === 0) await bringUpToDate(admin);
    let rows = admin.from("order_issue_requests").select("*");
    if (STATUSES.includes(wanted)) rows = rows.eq("status", wanted);
    const { data, error } = await rows
      .order("created_at", { ascending: wanted === "escalated" })
      .order("id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE);
    if (error) throw error;
    const found = (data ?? []) as IssueRow[];
    return reply({ requests: await issueViews(admin, found.slice(0, PAGE), "admin"), more: found.length > PAGE });
  } catch (err) {
    return err instanceof DomainServiceError ? domainErrorResponse(err) : issueFailure(err);
  }
}
