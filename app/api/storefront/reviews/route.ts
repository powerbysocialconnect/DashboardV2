import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { storeHasReviews } from "@/lib/reviews/plan";
import { evaluateStallAutoFlag } from "@/lib/stalls/moderation";
import type { Review, ReviewSummary } from "@/lib/reviews/types";
import {
  buildReviewSummary,
  checkReviewRateLimit,
  escapeIlikePattern,
  validateReviewSubmission,
} from "@/lib/reviews/validation";

const PUBLIC_REVIEW_COLUMNS =
  "id, rating, title, body, author_name, verified, owner_reply, owner_reply_at, created_at";

function formatPublicReview(row: {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  author_name: string;
  verified: boolean;
  owner_reply: string | null;
  owner_reply_at: string | null;
  created_at: string;
}): Review {
  return {
    id: row.id,
    author: row.author_name,
    rating: row.rating,
    ...(row.title ? { title: row.title } : {}),
    body: row.body,
    createdAt: row.created_at,
    verified: Boolean(row.verified),
    ownerReply: row.owner_reply ?? null,
    ownerReplyAt: row.owner_reply_at ?? null,
  };
}

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function orderContainsProduct(productsField: unknown, productId: string): boolean {
  if (!Array.isArray(productsField)) return false;
  return productsField.some((item) => {
    if (!item || typeof item !== "object") return false;
    const rec = item as Record<string, unknown>;
    return rec.product_id === productId || rec.productId === productId || rec.id === productId;
  });
}

/**
 * GET /api/storefront/reviews?storeId=<id>&productId=<id>
 * or  /api/storefront/reviews?storeId=<id>&productIds=<id1,id2,...>
 *
 * Returns ONLY published reviews without author_email.
 * If the store does not have reviews access (plan or add-on), returns empty results
 * while keeping existing rows untouched in the database.
 */
export async function GET(request: NextRequest) {
  try {
    const storeId = request.nextUrl.searchParams.get("storeId")?.trim();
    const productId = request.nextUrl.searchParams.get("productId")?.trim();
    const productIdsParam = request.nextUrl.searchParams.get("productIds")?.trim();

    if (!storeId) {
      return NextResponse.json({ error: "Missing storeId" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: store } = await admin
      .from("stores")
      .select("id, lane, current_plan_name, reviews_addon_active")
      .eq("id", storeId)
      .maybeSingle();

    if (!store || !storeHasReviews(store)) {
      return NextResponse.json(
        { summary: null, reviews: [], summaries: {} },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (productIdsParam) {
      const ids = Array.from(
        new Set(
          productIdsParam
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      ).slice(0, 100);

      if (ids.length === 0) {
        return NextResponse.json({ summaries: {} }, { headers: { "Cache-Control": "no-store" } });
      }

      const { data: rows } = await admin
        .from("product_reviews")
        .select("product_id, rating")
        .eq("store_id", storeId)
        .eq("status", "published")
        .in("product_id", ids);

      const grouped = new Map<string, number[]>();
      for (const row of (rows ?? []) as Array<{ product_id: string; rating: number }>) {
        const list = grouped.get(row.product_id) ?? [];
        list.push(row.rating);
        grouped.set(row.product_id, list);
      }

      const summaries: Record<string, ReviewSummary> = {};
      for (const [pid, ratings] of grouped.entries()) {
        const summary = buildReviewSummary(ratings);
        if (summary) summaries[pid] = summary;
      }

      return NextResponse.json(
        { summaries },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!productId) {
      return NextResponse.json({ error: "Missing productId" }, { status: 400 });
    }

    const { data: rows, error } = await admin
      .from("product_reviews")
      .select(PUBLIC_REVIEW_COLUMNS)
      .eq("store_id", storeId)
      .eq("product_id", productId)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
    }

    const reviews = ((rows ?? []) as Parameters<typeof formatPublicReview>[0][]).map(
      formatPublicReview
    );
    const summary = buildReviewSummary(reviews.map((r) => r.rating));

    let canReview = false;
    let eligibleOrderId: string | null = null;
    let buyerEmail: string | null = null;
    let buyerName: string | null = null;

    if (store.lane === "stall") {
      try {
        const supabase = await createServerSupabaseClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const userEmail = user?.email?.trim().toLowerCase() || "";
        if (user && userEmail) {
          const { data: matchingCustomers } = await admin
            .from("customers")
            .select("id, name, email")
            .eq("store_id", storeId)
            .ilike("email", escapeIlikePattern(userEmail));

          const customerIds = (matchingCustomers ?? []).map((c: { id: string }) => c.id);
          if (customerIds.length > 0) {
            const { data: candidateOrders } = await admin
              .from("orders")
              .select("id, status, payment_status, products")
              .eq("store_id", storeId)
              .in("customer_id", customerIds)
              .in("status", ["completed", "delivered"])
              .order("created_at", { ascending: false })
              .limit(50);

            const matchingOrders = ((candidateOrders ?? []) as Array<{
              id: string;
              status: string | null;
              payment_status: string | null;
              products: unknown;
            }>).filter(
              (ord) =>
                (ord.payment_status === "paid" || ord.status === "completed") &&
                orderContainsProduct(ord.products, productId)
            );

            if (matchingOrders.length > 0) {
              const orderIds = matchingOrders.map((o) => o.id);
              const { data: existingReviews } = await admin
                .from("product_reviews")
                .select("order_id")
                .in("order_id", orderIds);

              const reviewedOrderIds = new Set(
                ((existingReviews ?? []) as Array<{ order_id: string | null }>)
                  .map((r) => r.order_id)
                  .filter((id): id is string => Boolean(id))
              );
              const unreviewed = matchingOrders.find((o) => !reviewedOrderIds.has(o.id));
              if (unreviewed) {
                canReview = true;
                eligibleOrderId = unreviewed.id;
                buyerEmail = userEmail;
                const firstCust = (matchingCustomers ?? [])[0] as { name?: string | null } | undefined;
                buyerName = firstCust?.name?.trim() || null;
              }
            }
          }
        }
      } catch {
        // Non-blocking: unauthenticated visitors simply get canReview: false
      }
    }

    return NextResponse.json(
      { summary, reviews, canReview, eligibleOrderId, buyerEmail, buyerName },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    console.error("[storefront/reviews GET]", err);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
}

/**
 * POST /api/storefront/reviews
 * Submits a customer product review with validation, honeypot, rate limiting,
 * one-review-per-email-per-product enforcement, and verified-buyer matching.
 */
export async function POST(request: NextRequest) {
  try {
    const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const storeId = typeof raw.storeId === "string" ? raw.storeId.trim() : "";
    const productId = typeof raw.productId === "string" ? raw.productId.trim() : "";
    if (!storeId || !productId) {
      return NextResponse.json({ error: "Missing storeId or productId" }, { status: 400 });
    }

    const validated = validateReviewSubmission(raw);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    if (validated.honeypot) {
      // Quietly accept without storing spam
      return NextResponse.json({ ok: true, status: "pending" });
    }

    const { rating, title, body, authorName, authorEmail } = validated.data;
    const ip = getClientIp(request);

    if (
      !checkReviewRateLimit(`ip:${ip}`) ||
      !checkReviewRateLimit(`email:${storeId}:${authorEmail}`)
    ) {
      return NextResponse.json(
        { error: "Too many review submissions. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    const admin = createAdminClient();

    const [{ data: store }, { data: product }] = await Promise.all([
      admin
        .from("stores")
        .select("id, lane, current_plan_name, reviews_addon_active, reviews_auto_publish")
        .eq("id", storeId)
        .maybeSingle(),
      admin
        .from("products")
        .select("id, store_id")
        .eq("id", productId)
        .eq("store_id", storeId)
        .maybeSingle(),
    ]);

    if (!store || !storeHasReviews(store)) {
      return NextResponse.json(
        { error: "Reviews are not enabled for this store." },
        { status: 403 }
      );
    }

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    const isStall = store.lane === "stall";
    const requestedOrderId =
      typeof raw.orderId === "string" && /^[0-9a-f-]{36}$/i.test(raw.orderId.trim())
        ? raw.orderId.trim()
        : null;

    if (isStall && !requestedOrderId) {
      return NextResponse.json(
        { error: "Please enter your completed order ID to leave a verified buyer review." },
        { status: 400 }
      );
    }

    // Check duplicate review for same order (one review per order) or same email + product
    if (requestedOrderId) {
      const { data: existingOrderReview } = await admin
        .from("product_reviews")
        .select("id")
        .eq("order_id", requestedOrderId)
        .maybeSingle();

      if (existingOrderReview) {
        return NextResponse.json(
          { error: "A review has already been submitted for this order." },
          { status: 409 }
        );
      }
    }

    if (!isStall) {
      const { data: existing } = await admin
        .from("product_reviews")
        .select("id")
        .eq("store_id", storeId)
        .eq("product_id", productId)
        .eq("author_email", authorEmail)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: "You have already submitted a review for this product." },
          { status: 409 }
        );
      }
    }

    // Verified buyer check: paid/completed order for this product by this email in this store
    let verified = false;
    let matchedOrderId: string | null = null;
    const { data: customerRows } = await admin
      .from("customers")
      .select("id")
      .eq("store_id", storeId)
      .ilike("email", escapeIlikePattern(authorEmail))
      .limit(5);

    const customerIds = ((customerRows ?? []) as Array<{ id: string }>).map((c) => c.id);
    if (customerIds.length > 0) {
      let ordersQuery = admin
        .from("orders")
        .select("id, products, payment_status, status, fulfillment_status")
        .eq("store_id", storeId)
        .in("customer_id", customerIds);

      if (requestedOrderId) {
        ordersQuery = ordersQuery.eq("id", requestedOrderId);
      }

      const { data: paidOrders } = await ordersQuery
        .order("created_at", { ascending: false })
        .limit(50);

      for (const ord of (paidOrders ?? []) as Array<{
        id: string;
        products: unknown;
        payment_status?: string | null;
        status?: string | null;
        fulfillment_status?: string | null;
      }>) {
        const ordStatus = String(ord.status ?? "").toLowerCase();
        const fulStatus = String(ord.fulfillment_status ?? "").toLowerCase();
        const isCompleted =
          ord.payment_status === "paid" ||
          ["paid", "completed", "shipped", "delivered", "fulfilled"].includes(ordStatus) ||
          ["delivered", "fulfilled"].includes(fulStatus);
        if (isCompleted && orderContainsProduct(ord.products, productId)) {
          verified = true;
          matchedOrderId = ord.id;
          break;
        }
      }
    }

    if (isStall && (!verified || !matchedOrderId)) {
      return NextResponse.json(
        { error: "Only verified buyers with a completed order for this item can leave a review." },
        { status: 403 }
      );
    }

    const status = isStall || store.reviews_auto_publish === true ? "published" : "pending";

    const { data: inserted, error: insertError } = await admin
      .from("product_reviews")
      .insert({
        store_id: storeId,
        product_id: productId,
        order_id: matchedOrderId,
        rating,
        title,
        body,
        author_name: authorName,
        author_email: authorEmail,
        verified,
        status,
      })
      .select(PUBLIC_REVIEW_COLUMNS)
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: isStall ? "A review has already been submitted for this order." : "You have already submitted a review for this product." },
          { status: 409 }
        );
      }
      console.error("[storefront/reviews POST]", insertError);
      return NextResponse.json({ error: "Could not save your review." }, { status: 500 });
    }

    if (isStall) {
      await evaluateStallAutoFlag(admin, storeId);
    }

    return NextResponse.json(
      {
        ok: true,
        status,
        verified,
        review: formatPublicReview(inserted as Parameters<typeof formatPublicReview>[0]),
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("[storefront/reviews POST]", err);
    return NextResponse.json({ error: "Could not save your review." }, { status: 500 });
  }
}
