import crypto from "crypto";

/**
 * Shared helpers for the Stalls cron routes. Both routes run once a day (Vercel Hobby limit), so each
 * sweep must drain its whole queue in one call instead of taking one small batch per run.
 */

/** True only for `Authorization: Bearer <CRON_SECRET>`. Fails closed when the secret is unset or blank. */
export function isAuthorizedCronRequest(authHeader: string | null, cronSecret: string | undefined | null): boolean {
  const secret = cronSecret?.trim();
  if (!secret || !authHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/** Stop starting new work this long before the function limit, so a run always returns its summary. */
export const CRON_SAFETY_MARGIN_MS = 10_000;

export function cronDeadline(startMs: number, maxDurationSeconds: number): number {
  return startMs + maxDurationSeconds * 1000 - CRON_SAFETY_MARGIN_MS;
}

/** The stock sweep looks back 3 days, so one missed daily run never loses an order. */
export const STOCK_RECONCILE_LOOKBACK_HOURS = 72;
/**
 * The stock sweep skips orders touched in the last 10 minutes: a webhook may still be between the
 * stock decrement and the stock_decremented marker, and reconciling then would decrement twice.
 */
export const STOCK_RECONCILE_SETTLE_MINUTES = 10;

/** Time window for the stock reconcile sweep: created within the lookback, untouched while settling. */
export function stockReconcileWindow(startMs: number): { createdAfterIso: string; updatedBeforeIso: string } {
  return {
    createdAfterIso: new Date(startMs - STOCK_RECONCILE_LOOKBACK_HOURS * 60 * 60 * 1000).toISOString(),
    updatedBeforeIso: new Date(startMs - STOCK_RECONCILE_SETTLE_MINUTES * 60 * 1000).toISOString(),
  };
}

/**
 * Drains a queue whose rows leave the query once handled (the usual case: the update changes the
 * filtered status). Rows that fail stay in the query, so the next page skips them with an offset equal
 * to the failures so far. This needs a stable `order by id` in `fetchPage`.
 *
 * `handle` returns true when the row left the queue, false when it is still there (a failure).
 * Stops when a page is empty, a page is all failures with nothing new, or the deadline passes.
 */
export async function drainQueue<Row>(opts: {
  pageSize: number;
  deadlineMs: number;
  now?: () => number;
  fetchPage: (offset: number, pageSize: number) => Promise<Row[]>;
  handle: (row: Row) => Promise<boolean>;
}): Promise<{ handled: number; stuck: number; timedOut: boolean }> {
  const now = opts.now ?? Date.now;
  let handled = 0;
  let stuck = 0;
  while (true) {
    if (now() >= opts.deadlineMs) return { handled, stuck, timedOut: true };
    const page = await opts.fetchPage(stuck, opts.pageSize);
    if (page.length === 0) return { handled, stuck, timedOut: false };
    for (const row of page) {
      if (now() >= opts.deadlineMs) return { handled, stuck, timedOut: true };
      if (await opts.handle(row)) handled++;
      else stuck++;
    }
    if (page.length < opts.pageSize) return { handled, stuck, timedOut: false };
  }
}
