import { normalizePlanSlug, type CanonicalPlanSlug } from "@/lib/billing/resolveStorePlan";

/**
 * Single source of truth for newsletter subscriber limits per plan.
 * `null` means unlimited.
 */
export const SUBSCRIBER_LIMITS: Record<CanonicalPlanSlug, number | null> = {
  "launch-store": 100,
  "starter-site": 100,
  "stall-basic": 100,

  "starter-store": 500,
  "basic-site": 500,
  "stall-plus": 500,

  "growth-store": 2000,
  "growth-site": 2000,
  "stall-pro": 2000,
  // Maintenance plans map to their Growth-tier neighbour.
  "maintain-store": 2000,
  "maintain-site": 2000,

  "premium-store": 10000,
  "premium-site": 10000,

  "pro-store": null,
  "pro-site": null,
  "website-blog": null,
  "website-store-blog": null,
  "website-bookings-blog": null,
  "custom-store": null,
  "custom-site": null,
};

/** Limit for a site whose plan does not resolve (new site, trial). Mirrors newsletter_subscriber_limit() ELSE. */
export const DEFAULT_SUBSCRIBER_LIMIT = 100;

/** Owner sees an approaching-limit notice at 80% of their plan's subscriber allowance. */
export const SUBSCRIBER_WARNING_THRESHOLD = 0.8;

/**
 * Resolves the subscriber limit from a raw plan name (or active admin override slug).
 * Returns `null` for unlimited plans. A missing or unrecognised plan (new site, trial) gets the smallest limit so the box always works.
 */
export function getSubscriberLimitForPlan(planName: string | null | undefined): number | null {
  const slug = normalizePlanSlug(planName);
  if (!slug) return DEFAULT_SUBSCRIBER_LIMIT;
  return SUBSCRIBER_LIMITS[slug];
}

export interface SubscriberUsageState {
  count: number;
  limit: number | null;
  remaining: number | null;
  isFull: boolean;
  isNearLimit: boolean;
  percentUsed: number | null;
}

export function getSubscriberUsageState(count: number, limit: number | null): SubscriberUsageState {
  const safeCount = Math.max(0, Math.floor(count));
  if (limit === null) {
    return {
      count: safeCount,
      limit: null,
      remaining: null,
      isFull: false,
      isNearLimit: false,
      percentUsed: null,
    };
  }
  const safeLimit = Math.max(0, Math.floor(limit));
  const isFull = safeCount >= safeLimit;
  const remaining = Math.max(0, safeLimit - safeCount);
  const percentUsed = safeLimit > 0 ? Math.min(100, Math.round((safeCount / safeLimit) * 100)) : 100;
  const isNearLimit = !isFull && safeLimit > 0 && safeCount / safeLimit >= SUBSCRIBER_WARNING_THRESHOLD;
  return {
    count: safeCount,
    limit: safeLimit,
    remaining,
    isFull,
    isNearLimit,
    percentUsed,
  };
}

export interface SubscriberCsvRow {
  email: string;
  consented_at: string;
  source_page: string;
  consent_text: string;
}

/** Escapes a single CSV cell against spreadsheet formula injection (=, +, -, @, tab, CR) and RFC 4180 quoting. */
export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatSubscribersCsv(rows: SubscriberCsvRow[]): string {
  const header = ["Email", "Date joined", "Source page", "Consent text"].map(escapeCsvCell).join(",");
  const lines = rows.map((row) =>
    [row.email, row.consented_at, row.source_page, row.consent_text].map(escapeCsvCell).join(",")
  );
  return [header, ...lines].join("\r\n");
}

/** Escapes LIKE wildcards so a search for "100%" or "a_b" matches literally. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
