import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";

/**
 * POST /api/admin/stalls/[id]/unlimited-items
 * Body: { enabled: boolean }
 * Admin only. Lifts (or restores) the plan item cap for one stall. Records who set it and when,
 * and writes a row to stall_admin_audit_log. The cap itself is enforced server-side
 * (stall-items route, get_store_entitlements, import runner); this route only flips the flag.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const { user: adminUser } = await requireAdminUser();
    const admin = createAdminClient();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object" || typeof body.enabled !== "boolean") {
      return NextResponse.json({ error: "Send enabled as true or false." }, { status: 400 });
    }
    const enabled = body.enabled;

    const { data: store, error: storeErr } = await admin
      .from("stores")
      .select("id, lane, current_plan_name, unlimited_items")
      .eq("id", storeId)
      .maybeSingle();

    if (storeErr || !store || store.lane !== "stall") {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const setAt = new Date().toISOString();
    const { error: updateError } = await admin
      .from("stores")
      .update({
        unlimited_items: enabled,
        unlimited_items_by: adminUser.id,
        unlimited_items_at: setAt,
      })
      .eq("id", storeId);

    if (updateError) {
      console.error("[admin/stalls/unlimited-items POST]", updateError);
      return NextResponse.json({ error: "Could not save the unlimited items setting." }, { status: 500 });
    }

    const { error: auditError } = await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: adminUser.id,
      action: enabled ? "unlimited_items_on" : "unlimited_items_off",
      old_plan: store.current_plan_name,
      new_plan: store.current_plan_name,
      metadata: { previous: store.unlimited_items === true, next: enabled },
    });
    if (auditError) {
      console.error("[admin/stalls/unlimited-items audit]", auditError);
      return NextResponse.json(
        { error: "Saved, but the audit log entry failed. Check the audit log before relying on it.", saved: true },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      unlimited_items: enabled,
      unlimited_items_by: adminUser.id,
      unlimited_items_at: setAt,
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
