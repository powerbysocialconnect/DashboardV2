import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { sendResendEmail } from "@/lib/email/resend";

const VALID_ACTIONS = new Set([
  "close",
  "reopen",
  "pause",
  "freeze_payouts",
  "unfreeze_payouts",
  "warn",
  "hide_item",
  "dismiss_report",
]);

/**
 * POST /api/admin/stalls/[id]/moderate
 * Executes a moderation action on a stall (and optionally resolves a report) + logs to audit log.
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
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const action = typeof body.action === "string" ? body.action.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
    const reportId = typeof body.reportId === "string" && body.reportId.trim() ? body.reportId.trim() : null;
    const productId = typeof body.productId === "string" && body.productId.trim() ? body.productId.trim() : null;

    if (!VALID_ACTIONS.has(action)) {
      return NextResponse.json({ error: "Invalid moderation action." }, { status: 400 });
    }

    const { data: store } = await admin
      .from("stores")
      .select("id, name, lane, owner_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || store.lane !== "stall") {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const nowIso = new Date().toISOString();

    if (action === "close") {
      if (!reason) {
        return NextResponse.json({ error: "Please provide a reason for closing this stall." }, { status: 400 });
      }
      await admin
        .from("stores")
        .update({
          stall_open: false,
          stall_closed_reason: reason,
          stall_closed_at: nowIso,
          stall_closed_by: adminUser.id,
        })
        .eq("id", storeId);
    } else if (action === "reopen") {
      await admin
        .from("stores")
        .update({
          stall_open: true,
          stall_paused: false,
          stall_closed_reason: null,
          stall_closed_at: null,
          stall_closed_by: null,
          auto_flagged: false,
          auto_flag_reason: null,
          auto_flagged_at: null,
          payouts_frozen: false,
        })
        .eq("id", storeId);
    } else if (action === "pause") {
      await admin
        .from("stores")
        .update({ stall_paused: true, stall_open: false })
        .eq("id", storeId);
    } else if (action === "freeze_payouts") {
      await admin
        .from("stores")
        .update({ payouts_frozen: true })
        .eq("id", storeId);
    } else if (action === "unfreeze_payouts") {
      await admin
        .from("stores")
        .update({ payouts_frozen: false })
        .eq("id", storeId);
    } else if (action === "hide_item") {
      if (!productId) {
        return NextResponse.json({ error: "Missing product ID to hide." }, { status: 400 });
      }
      await admin
        .from("products")
        .update({ active: false, status: "draft", pinned: false })
        .eq("id", productId)
        .eq("store_id", storeId);
    } else if (action === "warn") {
      const warningText = reason || note;
      if (!warningText) {
        return NextResponse.json({ error: "Please enter a warning message." }, { status: 400 });
      }
      await admin.from("project_notes").insert({
        store_id: storeId,
        sender_role: "admin",
        message: `[Moderation warning] ${warningText}`,
        is_read: false,
        is_urgent: true,
      });

      const { data: owner } = await admin
        .from("profiles")
        .select("email")
        .eq("id", store.owner_id)
        .maybeSingle();

      if (owner?.email) {
        await sendResendEmail({
          to: owner.email,
          subject: `Important notice about your stall "${store.name}"`,
          text: `Hi,\n\nOur moderation team sent a warning regarding your stall "${store.name}":\n\n${warningText}\n\nPlease review your listings to avoid your stall being paused or closed.\n\nPixeoCommerce`,
        });
      }
    }

    if (reportId) {
      await admin
        .from("stall_reports")
        .update({
          status: action === "dismiss_report" ? "dismissed" : "resolved",
          admin_action: action === "dismiss_report" ? "dismiss" : action,
          admin_note: reason || note || null,
          resolved_by: adminUser.id,
          resolved_at: nowIso,
        })
        .eq("id", reportId)
        .eq("store_id", storeId);
    }

    await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: adminUser.id,
      action,
      reason: reason || null,
      note: note || null,
      metadata: {
        ...(reportId ? { report_id: reportId } : {}),
        ...(productId ? { product_id: productId } : {}),
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
