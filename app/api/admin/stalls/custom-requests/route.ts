import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { CUSTOM_STALL_REQUEST_STATUSES, type CustomStallRequestStatus } from "@/lib/stalls/customRequest";

async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.is_admin !== true) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) } as const;
  }
  return { admin, user } as const;
}

/**
 * GET /api/admin/stalls/custom-requests
 * Admin inbox for custom stall requests (for /admin/stalls).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const statusParam = request.nextUrl.searchParams.get("status")?.trim();
  let query = auth.admin
    .from("stall_custom_requests")
    .select(
      "id, store_id, user_id, contact_email, summary, budget_range, deadline, reference_urls, status, admin_notes, created_at, updated_at, stores(name, subdomain, current_plan_name)"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (statusParam && CUSTOM_STALL_REQUEST_STATUSES.has(statusParam as CustomStallRequestStatus)) {
    query = query.eq("status", statusParam);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Could not load custom stall requests." }, { status: 500 });
  }
  return NextResponse.json({ requests: data ?? [] });
}
