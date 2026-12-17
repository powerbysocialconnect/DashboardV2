import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import {
  isWebsiteOnlyPlanForReviews,
  planIncludesReviews,
  storeCanPurchaseReviewsAddon,
  storeHasReviews,
} from "@/lib/reviews/plan";
import { setStorefrontReviewsEnabled } from "@/lib/billing/reviewsAddon";
import type { DashboardReview, ReviewStatus } from "@/lib/reviews/types";

/**
 * GET /api/dashboard/stores/[id]/reviews
 * Lists reviews for the store with status/rating/product/verified filters + store settings.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data: storeRow } = await access.admin
      .from("stores")
      .select(
        "id, name, current_plan_name, reviews_addon_active, reviews_auto_publish, reviews_request_email_enabled"
      )
      .eq("id", storeId)
      .maybeSingle();

    if (!storeRow) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const hasAccess = storeHasReviews(storeRow);
    const includedInPlan = planIncludesReviews(storeRow.current_plan_name);
    const websiteOnly = isWebsiteOnlyPlanForReviews(storeRow.current_plan_name);
    const canPurchaseAddon = storeCanPurchaseReviewsAddon(storeRow);

    const statusParam = (request.nextUrl.searchParams.get("status") || "all").toLowerCase();
    const ratingParam = request.nextUrl.searchParams.get("rating");
    const productIdParam = request.nextUrl.searchParams.get("productId")?.trim() || "";
    const verifiedParam = request.nextUrl.searchParams.get("verified");

    // Load all rows for counts + filtered list
    const { data: allRows, error } = await access.admin
      .from("product_reviews")
      .select(
        "id, store_id, product_id, order_id, rating, title, body, author_name, author_email, verified, status, owner_reply, owner_reply_at, created_at, updated_at"
      )
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
    }

    const rows = (allRows ?? []) as Array<{
      id: string;
      store_id: string;
      product_id: string;
      order_id: string | null;
      rating: number;
      title: string | null;
      body: string;
      author_name: string;
      author_email: string;
      verified: boolean;
      status: ReviewStatus;
      owner_reply: string | null;
      owner_reply_at: string | null;
      created_at: string;
      updated_at: string;
    }>;

    const counts = {
      all: rows.length,
      pending: rows.filter((r) => r.status === "pending").length,
      published: rows.filter((r) => r.status === "published").length,
      hidden: rows.filter((r) => r.status === "hidden").length,
    };

    const productIds = Array.from(new Set(rows.map((r) => r.product_id)));
    const productMap = new Map<
      string,
      { name: string; handle: string | null; image_url: string | null }
    >();
    if (productIds.length > 0) {
      const { data: prods } = await access.admin
        .from("products")
        .select("id, name, handle, image_url")
        .eq("store_id", storeId)
        .in("id", productIds);

      for (const p of (prods ?? []) as Array<{
        id: string;
        name: string;
        handle?: string | null;
        image_url?: string | null;
      }>) {
        productMap.set(p.id, {
          name: p.name,
          handle: p.handle ?? null,
          image_url: p.image_url ?? null,
        });
      }
    }

    const filtered = rows.filter((r) => {
      if (statusParam !== "all" && r.status !== statusParam) return false;
      if (ratingParam && Number(ratingParam) >= 1 && Number(ratingParam) <= 5) {
        if (r.rating !== Number(ratingParam)) return false;
      }
      if (productIdParam && r.product_id !== productIdParam) return false;
      if (verifiedParam === "true" && !r.verified) return false;
      if (verifiedParam === "false" && r.verified) return false;
      return true;
    });

    const reviews: DashboardReview[] = filtered.map((r) => {
      const prod = productMap.get(r.product_id);
      return {
        id: r.id,
        storeId: r.store_id,
        productId: r.product_id,
        productName: prod?.name ?? "Deleted product",
        productHandle: prod?.handle ?? null,
        productImage: prod?.image_url ?? null,
        orderId: r.order_id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        authorName: r.author_name,
        authorEmail: r.author_email,
        verified: Boolean(r.verified),
        status: r.status,
        ownerReply: r.owner_reply,
        ownerReplyAt: r.owner_reply_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });

    const products = Array.from(productMap.entries()).map(([id, p]) => ({
      id,
      name: p.name,
    }));

    const { data: themeRow } = await access.admin
      .from("store_theme_configs")
      .select("theme_settings")
      .eq("store_id", storeId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const themeSettings =
      themeRow?.theme_settings && typeof themeRow.theme_settings === "object"
        ? (themeRow.theme_settings as Record<string, unknown>)
        : {};
    const reviewsEnabledOnStorefront = themeSettings.reviewsEnabled === true;

    return NextResponse.json(
      {
        storeName: storeRow.name,
        planName: storeRow.current_plan_name,
        hasAccess,
        includedInPlan,
        websiteOnly,
        canPurchaseAddon,
        addonActive: Boolean(storeRow.reviews_addon_active),
        settings: {
          reviewsEnabled: reviewsEnabledOnStorefront,
          autoPublish: Boolean(storeRow.reviews_auto_publish),
          requestEmailEnabled: storeRow.reviews_request_email_enabled !== false,
        },
        counts,
        products,
        reviews,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("[dashboard/reviews GET]", err);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
}

/**
 * PATCH /api/dashboard/stores/[id]/reviews
 * Updates store-level review settings (auto-publish, fulfilment review-request email).
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: storeId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = (await request.json().catch(() => ({}))) as {
      reviewsEnabled?: unknown;
      autoPublish?: unknown;
      requestEmailEnabled?: unknown;
    };

    const patch: Record<string, boolean> = {};
    if (typeof body.autoPublish === "boolean") {
      patch.reviews_auto_publish = body.autoPublish;
    }
    if (typeof body.requestEmailEnabled === "boolean") {
      patch.reviews_request_email_enabled = body.requestEmailEnabled;
    }

    const hasStorefrontToggle = typeof body.reviewsEnabled === "boolean";
    if (Object.keys(patch).length === 0 && !hasStorefrontToggle) {
      return NextResponse.json({ error: "No settings provided" }, { status: 400 });
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await access.admin.from("stores").update(patch).eq("id", storeId);
      if (error) {
        return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
      }
    }

    if (hasStorefrontToggle) {
      await setStorefrontReviewsEnabled(access.admin, storeId, body.reviewsEnabled as boolean);
    }

    return NextResponse.json({
      ok: true,
      ...patch,
      ...(hasStorefrontToggle ? { reviewsEnabled: body.reviewsEnabled } : {}),
    });
  } catch (err: unknown) {
    console.error("[dashboard/reviews PATCH]", err);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
