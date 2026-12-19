import { NextRequest, NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/stores/assertStoreOwnerOrAdmin";
import { REVIEW_REPLY_MAX, sanitizeReviewText } from "@/lib/reviews/validation";
import { isStallStore } from "@/lib/stalls/plans";

const VALID_STATUSES = new Set(["pending", "published", "hidden"]);

/**
 * PATCH /api/dashboard/stores/[id]/reviews/[reviewId]
 * Publish, hide, or save an owner reply on a review.
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ id: string; reviewId: string }> }
) {
  const { id: storeId, reviewId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = (await request.json().catch(() => ({}))) as {
      status?: unknown;
      ownerReply?: unknown;
    };

    const [{ data: storeRow }, { data: existingReview }] = await Promise.all([
      access.admin.from("stores").select("lane, current_plan_name").eq("id", storeId).maybeSingle(),
      access.admin
        .from("product_reviews")
        .select("id, owner_reply")
        .eq("id", reviewId)
        .eq("store_id", storeId)
        .maybeSingle(),
    ]);

    if (!existingReview) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }

    const isStall = isStallStore(storeRow);
    const isAdmin = access.isAdmin === true;

    if (isStall && !isAdmin) {
      if (body.status === "hidden" || body.status === "pending") {
        return NextResponse.json(
          { error: "Stall reviews cannot be hidden by the seller." },
          { status: 403 }
        );
      }
      if (body.ownerReply !== undefined && existingReview.owner_reply) {
        return NextResponse.json(
          { error: "You have already replied to this review." },
          { status: 409 }
        );
      }
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !VALID_STATUSES.has(body.status)) {
        return NextResponse.json({ error: "Invalid review status" }, { status: 400 });
      }
      patch.status = body.status;
    }

    if (body.ownerReply !== undefined) {
      if (body.ownerReply === null || body.ownerReply === "") {
        patch.owner_reply = null;
        patch.owner_reply_at = null;
      } else {
        const clean = sanitizeReviewText(body.ownerReply, REVIEW_REPLY_MAX);
        patch.owner_reply = clean || null;
        patch.owner_reply_at = clean ? new Date().toISOString() : null;
      }
    }

    const { data, error } = await access.admin
      .from("product_reviews")
      .update(patch)
      .eq("id", reviewId)
      .eq("store_id", storeId)
      .select("id, status, owner_reply, owner_reply_at, updated_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Failed to update review" }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, review: data });
  } catch (err: unknown) {
    console.error("[dashboard/reviews/[reviewId] PATCH]", err);
    return NextResponse.json({ error: "Failed to update review" }, { status: 500 });
  }
}

/**
 * DELETE /api/dashboard/stores/[id]/reviews/[reviewId]
 */
export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; reviewId: string }> }
) {
  const { id: storeId, reviewId } = await props.params;
  try {
    const access = await assertStoreOwnerOrAdmin(storeId);
    if ("error" in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { data: storeRow } = await access.admin
      .from("stores")
      .select("lane, current_plan_name")
      .eq("id", storeId)
      .maybeSingle();

    if (isStallStore(storeRow) && !access.isAdmin) {
      return NextResponse.json(
        { error: "Stall reviews cannot be deleted by the seller." },
        { status: 403 }
      );
    }

    const { error } = await access.admin
      .from("product_reviews")
      .delete()
      .eq("id", reviewId)
      .eq("store_id", storeId);

    if (error) {
      return NextResponse.json({ error: "Failed to delete review" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("[dashboard/reviews/[reviewId] DELETE]", err);
    return NextResponse.json({ error: "Failed to delete review" }, { status: 500 });
  }
}
