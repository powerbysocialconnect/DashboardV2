import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { validateStallDigitalFilePath, verifyOrderBuyerToken } from "@/lib/stalls/money";
import { buyerOwnsOrder } from "@/lib/stalls/buyerOrders";
import { checkStallRateLimit, extractClientIp } from "@/lib/stalls/rateLimit";

/**
 * GET /api/stalls/orders/[orderId]/download?token=...&productId=...
 * Private signed download link for Stall Pro digital items.
 * - DB-backed rate limiting
 * - Constant-time verification of hashed buyer token
 * - Strict 'stall-digital' bucket and `${store_id}/` prefix validation (rejects `..`)
 */
export async function GET(req: NextRequest, props: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await props.params;
  const token = req.nextUrl.searchParams.get("token");
  const productId = req.nextUrl.searchParams.get("productId");

  if (!productId) {
    return NextResponse.json({ error: "Missing download link parameters." }, { status: 400 });
  }

  const admin = createAdminClient();
  const allowed = await checkStallRateLimit(
    admin,
    `download:${extractClientIp(req)}:${orderId}`,
    20,
    300
  );
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const tokenOk =
    (token && (await verifyOrderBuyerToken(admin, orderId, token))) || (await buyerOwnsOrder(admin, req, orderId));
  if (!tokenOk) {
    return NextResponse.json({ error: "Download link is invalid." }, { status: 404 });
  }

  const { data: order } = await admin
    .from("orders")
    .select(
      "id, store_id, payment_status, products, digital_waiver_accepted_at, digital_download_count"
    )
    .eq("id", orderId)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ error: "Download link is invalid." }, { status: 404 });
  }
  if (order.payment_status !== "paid") {
    return NextResponse.json({ error: "Payment must be completed before downloading." }, { status: 403 });
  }
  if (!order.digital_waiver_accepted_at) {
    return NextResponse.json(
      { error: "Digital cancellation waiver was not recorded on this order." },
      { status: 403 }
    );
  }

  const items = Array.isArray(order.products)
    ? (order.products as Array<{ product_id?: string; digital?: boolean }>)
    : [];
  const line = items.find((i) => i.product_id === productId && i.digital === true);
  if (!line) {
    return NextResponse.json({ error: "Digital item not found on this order." }, { status: 404 });
  }

  const { data: product } = await admin
    .from("products")
    .select("id, store_id, digital_file_path, digital_file_name")
    .eq("id", productId)
    .eq("store_id", order.store_id)
    .maybeSingle();

  if (!product?.digital_file_path) {
    return NextResponse.json(
      { error: "The seller has not attached a download file to this item yet." },
      { status: 404 }
    );
  }

  const checkedPath = validateStallDigitalFilePath(order.store_id, product.digital_file_path);
  if (!checkedPath.ok) {
    return NextResponse.json({ error: "Invalid digital file path." }, { status: 400 });
  }

  const { data: signed, error: signErr } = await admin.storage
    .from(checkedPath.bucket)
    .createSignedUrl(checkedPath.objectPath, 60, {
      download: product.digital_file_name || true,
    });

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: "Could not generate private download link." }, { status: 500 });
  }

  await admin
    .from("orders")
    .update({ digital_download_count: (order.digital_download_count ?? 0) + 1 })
    .eq("id", order.id);

  return NextResponse.redirect(signed.signedUrl, 302);
}
