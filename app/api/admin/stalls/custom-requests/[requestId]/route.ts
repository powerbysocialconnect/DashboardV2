import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/products/handle";
import { CUSTOM_STALL_REQUEST_STATUSES, type CustomStallRequestStatus } from "@/lib/stalls/customRequest";

type Props = { params: Promise<{ requestId: string }> };

/**
 * PATCH /api/admin/stalls/custom-requests/[requestId]
 * Admin updates status or internal admin_notes on a custom stall request.
 */
export async function PATCH(request: NextRequest, props: Props) {
  const { requestId } = await props.params;
  if (!isUuid(requestId)) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.is_admin !== true) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !CUSTOM_STALL_REQUEST_STATUSES.has(body.status as CustomStallRequestStatus)
    ) {
      return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
    }
    patch.status = body.status;
  }
  if (body.admin_notes !== undefined) {
    patch.admin_notes =
      typeof body.admin_notes === "string" ? body.admin_notes.trim().slice(0, 2000) || null : null;
  }

  const { data: updated, error: updateErr } = await admin
    .from("stall_custom_requests")
    .update(patch)
    .eq("id", requestId)
    .select(
      "id, store_id, contact_email, summary, budget_range, deadline, reference_urls, status, admin_notes, created_at, updated_at"
    )
    .maybeSingle();

  if (updateErr) {
    return NextResponse.json({ error: "Could not update request." }, { status: 500 });
  }
  if (!updated) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }
  return NextResponse.json({ request: updated });
}
