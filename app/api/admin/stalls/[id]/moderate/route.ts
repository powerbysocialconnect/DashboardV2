import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { renderStallModerationNotice } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import { shopKind } from "@/lib/stalls/shopKind";
import { storesWithHeldMoney } from "@/lib/stalls/heldMoney";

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
 * Executes a moderation action on a stall, store or website (and optionally resolves a report) and
 * logs it. Pause and close set the moderation hold only, so reopening never lifts a billing
 * suspension or the owner's own pause, disable or trash. `dismiss_report` without a report clears
 * the auto-flag.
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
      .select("id, name, lane, current_plan_name, branding, stall_upgrade, owner_id")
      .eq("id", storeId)
      .maybeSingle();

    if (!store) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }
    // The owner is told about their stall, store or website, and sent to the matching dashboard.
    const word = shopKind(store);
    const dashboardPath = word === "stall" ? "/dashboard/stall" : "/dashboard";

    if (action === "freeze_payouts" && word !== "stall" && !(await storesWithHeldMoney(admin, [storeId])).has(storeId)) {
      return NextResponse.json(
        { error: `We hold no money for this ${word}, so there is nothing to freeze.` },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    if (action === "close") {
      if (!reason) {
        return NextResponse.json({ error: `Please provide a reason for closing this ${word}.` }, { status: 400 });
      }
      const { error: modErr } = await admin
        .from("stores")
        .update({
          stall_closed_reason: reason,
          stall_closed_at: nowIso,
          stall_closed_by: adminUser.id,
        })
        .eq("id", storeId);
      if (modErr) {
        console.error("[admin/stalls/moderate close]", modErr);
        return NextResponse.json({ error: `Could not close ${word}.` }, { status: 500 });
      }
    } else if (action === "reopen") {
      const { error: modErr } = await admin
        .from("stores")
        .update({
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
      if (modErr) {
        console.error("[admin/stalls/moderate reopen]", modErr);
        return NextResponse.json({ error: `Could not reopen ${word}.` }, { status: 500 });
      }
    } else if (action === "pause") {
      const { error: modErr } = await admin
        .from("stores")
        .update({ stall_paused: true })
        .eq("id", storeId);
      if (modErr) {
        console.error("[admin/stalls/moderate pause]", modErr);
        return NextResponse.json({ error: `Could not pause ${word}.` }, { status: 500 });
      }
    } else if (action === "freeze_payouts") {
      const { error: modErr } = await admin
        .from("stores")
        .update({ payouts_frozen: true })
        .eq("id", storeId);
      if (modErr) {
        console.error("[admin/stalls/moderate freeze]", modErr);
        return NextResponse.json({ error: "Could not freeze payouts." }, { status: 500 });
      }
    } else if (action === "unfreeze_payouts") {
      const { error: modErr } = await admin
        .from("stores")
        .update({ payouts_frozen: false })
        .eq("id", storeId);
      if (modErr) {
        console.error("[admin/stalls/moderate unfreeze]", modErr);
        return NextResponse.json({ error: "Could not unfreeze payouts." }, { status: 500 });
      }
    } else if (action === "hide_item") {
      if (!productId) {
        return NextResponse.json({ error: "Missing product ID to hide." }, { status: 400 });
      }
      const { error: modErr } = await admin
        .from("products")
        .update({ active: false, status: "draft", pinned: false })
        .eq("id", productId)
        .eq("store_id", storeId);
      if (modErr) {
        console.error("[admin/stalls/moderate hide_item]", modErr);
        return NextResponse.json({ error: "Could not hide item." }, { status: 500 });
      }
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
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
        const rendered = renderStallModerationNotice({
          stallName: store.name,
          kind: "warning",
          reason: warningText,
          dashboardUrl: `${appUrl}${dashboardPath}`,
          siteWord: word,
        });
        await sendResendEmail({
          to: owner.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        });
      }
    }

    if (action === "dismiss_report" && !reportId) {
      const { error: flagErr } = await admin
        .from("stores")
        .update({ auto_flagged: false, auto_flag_reason: null, auto_flagged_at: null })
        .eq("id", storeId);
      if (flagErr) {
        console.error("[admin/stalls/moderate clear flag]", flagErr);
        return NextResponse.json({ error: "Could not clear the flag." }, { status: 500 });
      }
    }

    if (reportId) {
      const { error: repErr } = await admin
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
      if (repErr) {
        console.error("[admin/stalls/moderate report]", repErr);
        return NextResponse.json({ error: "Could not update report status." }, { status: 500 });
      }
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

    const noticeKind =
      action === "pause"
        ? "paused"
        : action === "close"
          ? "closed"
          : action === "freeze_payouts"
            ? "payouts_frozen"
            : null;
    if (noticeKind) {
      const { data: owner } = await admin
        .from("profiles")
        .select("email, full_name")
        .eq("id", store.owner_id)
        .maybeSingle();
      const ownerEmail = owner?.email?.trim();
      if (ownerEmail) {
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dashboard.pixeocommerce.com").replace(/\/+$/, "");
        const rendered = renderStallModerationNotice({
          stallName: store.name,
          firstName: String(owner?.full_name || "").trim().split(/\s+/)[0] || null,
          kind: noticeKind,
          reason:
            reason ||
            note ||
            (noticeKind === "paused"
              ? `Your ${word} was paused while our team reviews an issue.`
              : noticeKind === "payouts_frozen"
                ? "Payouts were temporarily paused pending a review."
                : `Your ${word} was closed by our moderation team.`),
          dashboardUrl: `${appUrl}${dashboardPath}`,
          siteWord: word,
        });
        await sendResendEmail({
          to: ownerEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        }).catch((err) => console.error("[admin/stalls/moderate] email failed:", err));
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return domainErrorResponse(err);
  }
}
