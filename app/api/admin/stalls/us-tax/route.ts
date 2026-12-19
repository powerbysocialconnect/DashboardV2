import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { US_STATES } from "@/lib/stalls/currencies";

async function requireAdmin() {
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await userClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { admin, user };
}

/**
 * GET /api/admin/stalls/us-tax
 * Returns US sales-tax running totals per state (paid US stall orders) and threshold settings.
 */
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const [{ data: orders }, { data: settings }] = await Promise.all([
    admin
      .from("orders")
      .select("buyer_state, total, subtotal")
      .eq("is_stall_order", true)
      .eq("payment_status", "paid")
      .eq("buyer_country", "US"),
    admin.from("stall_us_state_tax_settings").select("*"),
  ]);

  const byState = new Map<string, { salesCents: number; orderCount: number }>();
  for (const o of orders ?? []) {
    const code = (o.buyer_state || "").toUpperCase();
    if (!code) continue;
    const prev = byState.get(code) ?? { salesCents: 0, orderCount: 0 };
    prev.salesCents += Math.round(Number(o.total || 0) * 100);
    prev.orderCount += 1;
    byState.set(code, prev);
  }

  interface StateTaxSettingRow {
    state_code: string;
    threshold_cents?: number | null;
    threshold_orders?: number | null;
    tax_enabled?: boolean | null;
  }
  const settingsMap = new Map<string, StateTaxSettingRow>(
    ((settings ?? []) as StateTaxSettingRow[]).map((s) => [s.state_code, s])
  );

  const states = US_STATES.map((st) => {
    const totals = byState.get(st.code) ?? { salesCents: 0, orderCount: 0 };
    const cfg = settingsMap.get(st.code);
    const thresholdCents = Number(cfg?.threshold_cents ?? 10_000_000); // $100,000 default
    const thresholdOrders = Number(cfg?.threshold_orders ?? 200);
    const crossedThreshold =
      totals.salesCents >= thresholdCents || totals.orderCount >= thresholdOrders;
    return {
      stateCode: st.code,
      stateName: st.name,
      salesCents: totals.salesCents,
      orderCount: totals.orderCount,
      thresholdCents,
      thresholdOrders,
      taxEnabled: Boolean(cfg?.tax_enabled),
      crossedThreshold,
    };
  });

  return NextResponse.json({ states });
}

/**
 * PATCH /api/admin/stalls/us-tax
 * Enables or disables US sales tax collection for a state once it crosses its nexus threshold.
 */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin, user } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    stateCode?: string;
    taxEnabled?: boolean;
    thresholdCents?: number;
    thresholdOrders?: number;
  };

  const state = US_STATES.find((s) => s.code === (body.stateCode || "").toUpperCase());
  if (!state) return NextResponse.json({ error: "Unknown US state code." }, { status: 400 });

  const { data, error } = await admin
    .from("stall_us_state_tax_settings")
    .upsert(
      {
        state_code: state.code,
        state_name: state.name,
        tax_enabled: Boolean(body.taxEnabled),
        ...(typeof body.thresholdCents === "number" && body.thresholdCents >= 0
          ? { threshold_cents: Math.round(body.thresholdCents) }
          : {}),
        ...(typeof body.thresholdOrders === "number" && body.thresholdOrders >= 0
          ? { threshold_orders: Math.round(body.thresholdOrders) }
          : {}),
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "state_code" }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, state: data });
}
