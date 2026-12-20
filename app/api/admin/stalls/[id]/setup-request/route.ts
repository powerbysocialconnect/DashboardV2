import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { isUuid } from "@/lib/products/handle";
import { isStallStore } from "@/lib/stalls/plans";
import { findActiveStallSetupRequest } from "@/lib/stalls/setupService";
import { loadStallSetupRequests } from "@/lib/stalls/setupServiceServer";
import { sendStallSetupDoneEmail } from "@/lib/stalls/emailTriggers";
import { ADMIN_EDIT_COOKIE, parseAdminEditCookie } from "@/lib/admin/editStore";

type Props = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/stalls/[id]/setup-request
 * Admin marks an active paid Stall Setup Service request as Done.
 * Ends admin-edit access immediately, clears the admin-edit cookie if it points
 * to this stall, logs the completion, and emails the owner ("Your stall is set up").
 */
export async function PATCH(request: NextRequest, props: Props) {
  try {
    const { user: adminUser } = await requireAdminUser();
    const { id: storeId } = await props.params;
    if (!isUuid(storeId)) {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as { action?: unknown };
    if (body?.action !== "done") {
      return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: store } = await admin
      .from("stores")
      .select("id, name, lane")
      .eq("id", storeId)
      .maybeSingle();
    if (!store || !isStallStore(store)) {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const requests = await loadStallSetupRequests(admin, storeId);
    const active = findActiveStallSetupRequest(requests, new Date());
    if (!active) {
      return NextResponse.json({ error: "No active setup request for this stall." }, { status: 404 });
    }

    const now = new Date().toISOString();
    const { data: updated, error } = await admin
      .from("stall_setup_requests")
      .update({
        status: "done",
        completed_at: now,
        completed_by: adminUser.id,
        updated_at: now,
      })
      .eq("id", active.id)
      .in("status", ["paid", "in_progress"])
      .select("id, status, completed_at")
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: "Could not mark setup as done." }, { status: 500 });
    }

    // Clear the admin-edit cookie if this admin is currently editing this stall.
    const jar = await cookies();
    if (parseAdminEditCookie(jar.get(ADMIN_EDIT_COOKIE)?.value) === storeId.toLowerCase()) {
      jar.delete(ADMIN_EDIT_COOKIE);
    }

    await Promise.all([
      admin.from("store_admin_actions").insert({
        store_id: storeId,
        action_type: "stall_setup_done",
        action_details: {
          what: "Marked stall setup as done",
          request_id: active.id,
        },
        admin_user_id: adminUser.id,
      }),
      admin.from("stall_admin_audit_log").insert({
        store_id: storeId,
        admin_id: adminUser.id,
        action: "stall_setup_done",
        note: `Completed setup request ${active.id}`,
      }),
    ]);

    await sendStallSetupDoneEmail(admin, { storeId, requestId: active.id });

    return NextResponse.json({
      ok: true,
      request: {
        id: updated.id,
        status: updated.status,
        completedAt: updated.completed_at,
      },
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
