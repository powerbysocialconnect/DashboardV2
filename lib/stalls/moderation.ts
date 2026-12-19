import type { SupabaseClient } from "@supabase/supabase-js";

export const STALL_REPORT_REASONS = [
  { value: "not_received", label: "Item not received" },
  { value: "not_as_described", label: "Not as described" },
  { value: "fake", label: "Counterfeit or fake item" },
  { value: "scam", label: "Suspected scam" },
  { value: "offensive", label: "Offensive or illegal content" },
  { value: "other", label: "Other issue" },
] as const;

export type StallReportReason = (typeof STALL_REPORT_REASONS)[number]["value"];

const VALID_REASON_SET = new Set<string>(STALL_REPORT_REASONS.map((r) => r.value));

export function isValidStallReportReason(value: unknown): value is StallReportReason {
  return typeof value === "string" && VALID_REASON_SET.has(value);
}

export const AUTO_FLAG_REPORTS_30D_THRESHOLD = 3;
export const AUTO_FLAG_REVIEW_AVG_THRESHOLD = 2.5;
export const AUTO_FLAG_REVIEW_MIN_COUNT = 3;
export const AUTO_FLAG_REVIEW_WINDOW = 10;

/**
 * Checks whether a stall has crossed the safety thresholds (3+ reports in 30 days
 * or average rating < 2.5 across the last 10 published reviews).
 * When triggered, sets auto_flagged = true and payouts_frozen = true; closing remains a human decision.
 */
export async function evaluateStallAutoFlag(
  admin: SupabaseClient,
  storeId: string
): Promise<{ flagged: boolean; reason: string | null }> {
  const { data: store } = await admin
    .from("stores")
    .select("id, lane, auto_flagged, payouts_frozen")
    .eq("id", storeId)
    .maybeSingle();

  if (!store || store.lane !== "stall") {
    return { flagged: false, reason: null };
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [{ count: reportCount }, { data: recentReviews }] = await Promise.all([
    admin
      .from("stall_reports")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId)
      .gte("created_at", thirtyDaysAgo),
    admin
      .from("product_reviews")
      .select("rating")
      .eq("store_id", storeId)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(AUTO_FLAG_REVIEW_WINDOW),
  ]);

  let reason: string | null = null;
  if ((reportCount ?? 0) >= AUTO_FLAG_REPORTS_30D_THRESHOLD) {
    reason = `${reportCount} buyer reports in the last 30 days`;
  } else if (recentReviews && recentReviews.length >= AUTO_FLAG_REVIEW_MIN_COUNT) {
    const sum = recentReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    const avg = sum / recentReviews.length;
    if (avg < AUTO_FLAG_REVIEW_AVG_THRESHOLD) {
      reason = `Average rating ${avg.toFixed(1)}/5 over last ${recentReviews.length} reviews`;
    }
  }

  if (!reason) {
    return { flagged: Boolean(store.auto_flagged), reason: null };
  }

  if (!store.auto_flagged) {
    const now = new Date().toISOString();
    await admin
      .from("stores")
      .update({
        auto_flagged: true,
        auto_flag_reason: reason,
        auto_flagged_at: now,
        payouts_frozen: true,
      })
      .eq("id", storeId);

    await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: null,
      action: "auto_flag",
      reason,
      metadata: {
        report_count_30d: reportCount ?? 0,
        recent_review_count: recentReviews?.length ?? 0,
      },
    });
  }

  return { flagged: true, reason };
}
