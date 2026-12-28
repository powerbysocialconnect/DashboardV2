import { NextRequest, NextResponse } from "next/server";
import { NOT_RECOVERED } from "@/lib/issues/rules";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { refundStallOrder, releaseStallOrderPayout } from "@/lib/stalls/money";
import { shownPayoutStatus } from "@/lib/stalls/openPayouts";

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
 * GET /api/admin/stalls/orders
 * Lists frozen/disputed stall orders needing admin refund/release, paid-out ones whose refund stopped because the
 * seller's payout could not be taken back, and Trader stalls awaiting verification.
 */
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const stallOrders = () =>
    admin
      .from("orders")
      .select(
        "id, store_id, created_at, total, currency, seller_payout_minor, buyer_protection_fee_minor, payout_status, problem_reported_at, problem_reason, withdrawal_requested_at, withdrawal_status, stripe_transfer_id, lost_dispute_id"
      )
      .eq("is_stall_order", true);
  const [{ data: notRecovered }, { data: orders }, { data: traders }] = await Promise.all([
    stallOrders()
      // 'disputed' here is a lost dispute whose seller money could not be taken back.
      .in("payout_status", ["released", "disputed"])
      .like("problem_reason", `${NOT_RECOVERED}%`)
      .order("created_at", { ascending: false })
      .limit(100),
    stallOrders()
      .in("payout_status", ["frozen", "disputed", "held"])
      .is("lost_dispute_id", null)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("stores")
      .select(
        "id, name, subdomain, country, seller_type, trader_business_name, trader_business_address, trader_registration_number, trader_verified_at"
      )
      .eq("lane", "stall")
      .eq("seller_type", "trader")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return NextResponse.json({
    orders: [...(notRecovered ?? []), ...(orders ?? [])]
      .filter((o, i, all) => all.findIndex((other) => other.id === o.id) === i)
      .map(({ lost_dispute_id, ...o }) => ({ ...o, payout_status: shownPayoutStatus({ ...o, lost_dispute_id }) })),
    traders: traders ?? [],
  });
}

/**
 * POST /api/admin/stalls/orders
 * Admin actions: refund (100% incl. Buyer Protection), release held/frozen payout, or verify a Trader seller.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  const { admin } = auth;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "refund" | "release" | "verify_trader";
    orderId?: string;
    storeId?: string;
    reason?: string;
  };

  if (body.action === "refund" && body.orderId) {
    const res = await refundStallOrder(
      admin,
      body.orderId,
      body.reason?.trim() || "Upheld buyer claim — 100% refund including Buyer Protection",
      // A person at PixeoCommerce decided this, so a seller with no money left does not stop the buyer's refund.
      { coverSellerPart: true }
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true, refundId: res.refundId, transferReversalId: res.transferReversalId });
  }

  if (body.action === "release" && body.orderId) {
    const res = await releaseStallOrderPayout(admin, body.orderId, { allowFromFrozen: true });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true, transferId: res.transferId });
  }

  if (body.action === "verify_trader" && body.storeId) {
    const { error } = await admin
      .from("stores")
      .update({ trader_verified_at: new Date().toISOString() })
      .eq("id", body.storeId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid admin action." }, { status: 400 });
}
