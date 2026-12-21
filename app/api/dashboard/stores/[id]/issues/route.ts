import type { NextRequest } from "next/server";
import { issueViews, type IssueRow } from "@/lib/issues/data";
import { issueFailure } from "@/lib/issues/http";
import { sellerAccess } from "@/lib/issues/sellerAccess";
import { UNDECIDED } from "@/lib/issues/rules";
import { reply } from "@/lib/stalls/chatHttp";

const PAGE = 50;

/** Refund requests on this stall or store. ?open=1 shows only the ones waiting for a decision. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await sellerAccess((await params).id);
    if ("error" in access) return access.error;
    const { admin, store } = access;
    const query = request.nextUrl.searchParams;
    const page = Math.max(0, Math.min(1000, Math.floor(Number(query.get("page")) || 0)));
    let rows = admin.from("order_issue_requests").select("*").eq("store_id", store.id);
    if (query.get("open") === "1") rows = rows.in("status", UNDECIDED);
    const { data, error } = await rows
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE);
    if (error) throw error;
    const found = (data ?? []) as IssueRow[];
    return reply({
      requests: await issueViews(admin, found.slice(0, PAGE), "seller"),
      more: found.length > PAGE,
      canDecide: access.role === "seller",
    });
  } catch (err) {
    return issueFailure(err);
  }
}

