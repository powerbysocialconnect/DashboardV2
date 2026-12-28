import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { reportableKind } from "@/lib/stalls/shopKind";
import { evaluateStallAutoFlag, isValidStallReportReason } from "@/lib/stalls/moderation";
import { isAllowedStallAssetUrl } from "@/lib/stalls/look";

const MAX_REPORTS_PER_IP_PER_HOUR = 5;
const MAX_REPORTS_PER_IP_STORE_PER_HOUR = 3;

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

const MAX_REPORT_PHOTOS = 3;

function cleanStoragePhotoUrls(rawUrls: unknown, rawSingle: unknown, storeId: string): string[] {
  const candidates: unknown[] = Array.isArray(rawUrls)
    ? rawUrls
    : rawSingle
    ? [rawSingle]
    : [];
  const expectedPath = `/storage/v1/object/public/store-images/stall-reports/${storeId}/`;
  const clean: string[] = [];
  for (const item of candidates) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 500) continue;
    if (!isAllowedStallAssetUrl(trimmed)) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith(expectedPath)) {
        clean.push(parsed.toString());
        if (clean.length >= MAX_REPORT_PHOTOS) break;
      }
    } catch {
      // Ignore invalid URLs
    }
  }
  return clean;
}

/**
 * POST /api/storefront/stalls/report
 * Submits a buyer (or seller) report against a stall, a store or one of its items, rate-limited per IP,
 * and triggers automatic safety flagging if thresholds are crossed.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const storeId = typeof body.storeId === "string" ? body.storeId.trim() : "";
    const productId = typeof body.productId === "string" && body.productId.trim() ? body.productId.trim() : null;
    const reason = body.reason;
    const details = typeof body.details === "string" ? body.details.trim().slice(0, 2000) : "";
    const orderNumber = typeof body.orderNumber === "string" ? body.orderNumber.trim().slice(0, 64) : null;
    const reporterEmailRaw = typeof body.reporterEmail === "string" ? body.reporterEmail.trim().toLowerCase() : "";
    const reporterEmail = reporterEmailRaw && reporterEmailRaw.includes("@") ? reporterEmailRaw.slice(0, 254) : null;

    if (!storeId) {
      return NextResponse.json({ error: "Missing shop ID." }, { status: 400 });
    }
    const photoUrls = cleanStoragePhotoUrls(body.photoUrls, body.photoUrl, storeId);
    if (!isValidStallReportReason(reason)) {
      return NextResponse.json({ error: "Please choose a valid reason." }, { status: 400 });
    }
    if (reason === "other" && details.length < 5) {
      return NextResponse.json({ error: "Please add a short note explaining the issue." }, { status: 400 });
    }

    const ip = getClientIp(request);
    const admin = createAdminClient();

    // Any shop that sells can be reported
    const { data: store } = await admin
      .from("stores")
      .select("id, lane, current_plan_name, branding, stall_upgrade")
      .eq("id", storeId)
      .maybeSingle();

    const kind = reportableKind(store);
    if (!kind) {
      return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    }

    if (productId) {
      const { data: product } = await admin
        .from("products")
        .select("id")
        .eq("id", productId)
        .eq("store_id", storeId)
        .maybeSingle();
      if (!product) {
        return NextResponse.json({ error: `Item not found on this ${kind}.` }, { status: 404 });
      }
    }

    // DB-backed rate limit per IP
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    if (ip !== "unknown") {
      const [{ count: ipCount }, { count: ipStoreCount }] = await Promise.all([
        admin
          .from("stall_reports")
          .select("id", { count: "exact", head: true })
          .eq("reporter_ip", ip)
          .gte("created_at", oneHourAgo),
        admin
          .from("stall_reports")
          .select("id", { count: "exact", head: true })
          .eq("reporter_ip", ip)
          .eq("store_id", storeId)
          .gte("created_at", oneHourAgo),
      ]);

      if ((ipCount ?? 0) >= MAX_REPORTS_PER_IP_PER_HOUR || (ipStoreCount ?? 0) >= MAX_REPORTS_PER_IP_STORE_PER_HOUR) {
        return NextResponse.json(
          { error: "You have sent several reports recently. Please try again later." },
          { status: 429 }
        );
      }
    }

    // Optional orderNumber lookup (match by order id prefix or exact uuid)
    let matchedOrderId: string | null = null;
    if (orderNumber && /^[0-9a-f-]{36}$/i.test(orderNumber)) {
      const { data: ord } = await admin
        .from("orders")
        .select("id")
        .eq("id", orderNumber)
        .eq("store_id", storeId)
        .maybeSingle();
      if (ord) matchedOrderId = ord.id;
    }

    const { data: inserted, error } = await admin
      .from("stall_reports")
      .insert({
        store_id: storeId,
        product_id: productId,
        order_id: matchedOrderId,
        order_number: orderNumber || null,
        reporter_role: "buyer",
        reporter_email: reporterEmail,
        reason,
        details: details || null,
        photo_url: photoUrls[0] ?? null,
        photo_urls: photoUrls,
        reporter_ip: ip !== "unknown" ? ip : null,
        status: "open",
      })
      .select("id, created_at")
      .single();

    if (error || !inserted) {
      console.error("[storefront/stalls/report POST]", error);
      return NextResponse.json({ error: "Could not submit your report. Please try again." }, { status: 500 });
    }

    if (photoUrls.length > 0) {
      const storagePaths = photoUrls
        .map((u) => {
          try {
            const prefix = "/storage/v1/object/public/store-images/";
            const p = new URL(u).pathname;
            return p.startsWith(prefix) ? p.slice(prefix.length) : null;
          } catch {
            return null;
          }
        })
        .filter((p): p is string => Boolean(p));
      if (storagePaths.length > 0) {
        await admin
          .from("stall_report_uploads")
          .update({ attached_report_id: inserted.id })
          .eq("store_id", storeId)
          .in("storage_path", storagePaths);
      }
    }

    await evaluateStallAutoFlag(admin, storeId);

    return NextResponse.json({ ok: true, reportId: inserted.id }, { status: 201 });
  } catch (err) {
    console.error("[storefront/stalls/report POST]", err);
    return NextResponse.json({ error: "Could not submit your report." }, { status: 500 });
  }
}
