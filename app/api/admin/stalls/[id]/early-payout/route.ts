import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { domainErrorResponse, requireAdminUser } from "@/lib/domains/auth";
import { isStallOrWasStall } from "@/lib/stalls/upgraded";
import { normalizeEarlyPayoutPolicy, type StallEarlyPayoutPolicy } from "@/lib/stalls/shipping";

const ALLOWED: readonly StallEarlyPayoutPolicy[] = ["automatic", "always", "never"];

/**
 * POST /api/admin/stalls/[id]/early-payout
 * Body: { policy: "automatic" | "always" | "never" }
 * Admin only. Controls whether a buyer tapping "All good" releases payout early for this stall.
 * Records who changed it, when (created_at), and old/new value in stall_admin_audit_log.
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
    const rawPolicy = body && typeof body === "object" ? body.policy : null;
    if (typeof rawPolicy !== "string" || !ALLOWED.includes(rawPolicy as StallEarlyPayoutPolicy)) {
      return NextResponse.json(
        { error: "Send policy as automatic, always, or never." },
        { status: 400 }
      );
    }
    const nextPolicy = rawPolicy as StallEarlyPayoutPolicy;

    const { data: store, error: storeErr } = await admin
      .from("stores")
      .select("id, lane, current_plan_name, branding, stall_upgrade, early_payout_policy")
      .eq("id", storeId)
      .maybeSingle();

    if (storeErr || !store || !isStallOrWasStall(store)) {
      return NextResponse.json({ error: "Stall not found." }, { status: 404 });
    }

    const previous = normalizeEarlyPayoutPolicy(store.early_payout_policy);
    const { error: updateError } = await admin
      .from("stores")
      .update({ early_payout_policy: nextPolicy })
      .eq("id", storeId);

    if (updateError) {
      console.error("[admin/stalls/early-payout POST]", updateError);
      return NextResponse.json({ error: "Could not save the early payout setting." }, { status: 500 });
    }

    const { error: auditError } = await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: adminUser.id,
      action: "early_payout_policy_changed",
      old_plan: store.current_plan_name,
      new_plan: store.current_plan_name,
      metadata: { previous, next: nextPolicy },
    });
    if (auditError) {
      console.error("[admin/stalls/early-payout audit]", auditError);
      return NextResponse.json(
        { error: "Saved, but the audit log entry failed. Check the audit log before relying on it.", saved: true },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      early_payout_policy: nextPolicy,
    });
  } catch (err) {
    return domainErrorResponse(err);
  }
}