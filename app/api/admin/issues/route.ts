import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { DomainServiceError } from "@/lib/domains/service";
import { issueViews, type IssueRow } from "@/lib/issues/data";
import { issueFailure } from "@/lib/issues/http";
import { reply } from "@/lib/stalls/chatHttp";

const PAGE = 50;
const STATUSES = ["requested", "under_review", "escalated", "approved", "refunded", "rejected", "cancelled"];

/** Refund requests across PixeoCommerce, the escalated ones by default. */
export async function GET(request: NextRequest) {
  try {
    await requireAdminUser();
    const admin = createAdminClient();
    const query = request.nextUrl.searchParams;
    const wanted = query.get("status") ?? "escalated";
    const page = Math.max(0, Math.min(1000, Math.floor(Number(query.get("page")) || 0)));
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
