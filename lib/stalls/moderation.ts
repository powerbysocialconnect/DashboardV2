import { reportableKind } from "@/lib/stalls/shopKind";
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

/**
 * True when an admin has closed or paused a shop (stall, store or website).
 * Keep `stall_open` as the seller's own toggle only; public storefronts and checkout
 * must gate on `isStallBlocked(store)`.
 */
export function isStallBlocked(
  store:
    | {
        stall_closed_at?: string | null;
        stall_paused?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!store) return false;
  return Boolean(store.stall_closed_at) || Boolean(store.stall_paused);
}

export const AUTO_FLAG_REPORTS_30D_THRESHOLD = 3;
export const AUTO_FLAG_REVIEW_AVG_THRESHOLD = 2.5;
export const AUTO_FLAG_REVIEW_MIN_COUNT = 3;
export const AUTO_FLAG_REVIEW_WINDOW = 10;

/**
 * Counts distinct reporters in a 30-day report list so one person cannot spam
 * anonymous reports to auto-flag a seller. Order-matched reports count as 2.
 */
export function countWeightedDistinctReporters(
  reports: Array<{
    id: string;
    reporter_ip?: string | null;
    reporter_email?: string | null;
    order_id?: string | null;
  }>
): number {
  const seen = new Set<string>();
  let score = 0;
  for (const r of reports) {
    const email = r.reporter_email?.trim().toLowerCase();
    const ip = r.reporter_ip?.trim();
    const key = email
      ? `email:${email}`
      : ip
      ? `ip:${ip}`
      : r.order_id
      ? `order:${r.order_id}`
      : `anon:${r.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    score += r.order_id ? 2 : 1;
  }
  return score;
}

/**
 * Checks whether a shop has crossed the safety thresholds (3+ distinct/weighted reports
 * in 30 days or average rating < 2.5 across the last 10 published reviews).
 * Auto-flag only places the shop in the admin queue; freezing payouts or closing stays a human action.
 */
export async function evaluateStallAutoFlag(
  admin: SupabaseClient,
  storeId: string
): Promise<{ flagged: boolean; reason: string | null }> {
  const { data: store } = await admin
    .from("stores")
    .select("id, lane, current_plan_name, branding, stall_upgrade, auto_flagged")
    .eq("id", storeId)
    .maybeSingle();

  if (!store || !reportableKind(store)) {
    return { flagged: false, reason: null };
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: recentReports }, { data: recentReviews }] = await Promise.all([
    admin
      .from("stall_reports")
      .select("id, reporter_ip, reporter_email, order_id")
      .eq("store_id", storeId)
      .gte("created_at", thirtyDaysAgo)
      .limit(200),
    admin
      .from("product_reviews")
      .select("rating")
      .eq("store_id", storeId)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(AUTO_FLAG_REVIEW_WINDOW),
  ]);

  const weightedReportScore = countWeightedDistinctReporters(
    (recentReports ?? []) as Array<{
      id: string;
      reporter_ip?: string | null;
      reporter_email?: string | null;
      order_id?: string | null;
    }>
  );

  let reason: string | null = null;
  if (weightedReportScore >= AUTO_FLAG_REPORTS_30D_THRESHOLD) {
    reason = `${(recentReports ?? []).length} buyer reports from distinct reporters in the last 30 days`;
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
      })
      .eq("id", storeId);

    await admin.from("stall_admin_audit_log").insert({
      store_id: storeId,
      admin_id: null,
      action: "auto_flag",
      reason,
      metadata: {
        weighted_report_score_30d: weightedReportScore,
        raw_report_count_30d: (recentReports ?? []).length,
        recent_review_count: recentReviews?.length ?? 0,
      },
    });
  }

  return { flagged: true, reason };
}
