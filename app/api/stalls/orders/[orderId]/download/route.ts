import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * GET /api/stalls/orders/[orderId]/download?token=...&productId=...
 * Private signed download link for Stall Pro digital items.
 * Requires paid order, matching buyer access token, and recorded 14-day cancellation waiver.
 */
export async function GET(req: NextRequest, props: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await props.params;
  const token = req.nextUrl.searchParams.get("token");
  const productId = req.nextUrl.searchParams.get("productId");

  if (!token || !productId) {
    return NextResponse.json({ error: "Missing download link parameters." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select(
      "id, payment_status, products, buyer_access_token, digital_waiver_accepted_at, digital_download_count"
    )
    .eq("id", orderId)
    .eq("is_stall_order", true)
    .maybeSingle();

  if (!order || order.buyer_access_token !== token) {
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
    .select("id, digital_file_path, digital_file_name")
    .eq("id", productId)
    .maybeSingle();

  if (!product?.digital_file_path) {
    return NextResponse.json(
      { error: "The seller has not attached a download file to this item yet." },
      { status: 404 }
    );
  }

  // Bucket/path format: "bucket/path/to/file" or default "stall-digital" bucket.
  const rawPath = product.digital_file_path.replace(/^\/+/, "");
  const slashIdx = rawPath.indexOf("/");
  const bucket = slashIdx > 0 ? rawPath.slice(0, slashIdx) : "stall-digital";
  const objectPath = slashIdx > 0 ? rawPath.slice(slashIdx + 1) : rawPath;

  const { data: signed, error: signErr } = await admin.storage
    .from(bucket)
    .createSignedUrl(objectPath, 60, {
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
