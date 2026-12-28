import type { SubscriberCsvRow } from "@/lib/newsletter/limits";

export const CSV_PAGE_SIZE = 1000;

interface RangeQuery {
  select: (cols: string) => RangeQuery;
  eq: (col: string, val: string) => RangeQuery;
  order: (col: string, opts: { ascending: boolean }) => RangeQuery;
  range: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>;
}

/**
 * Reads every subscriber of a site, page by page in a stable order (created_at, then id).
 * One select returns at most 1,000 rows, so a bigger list would be cut short without this.
 */
export async function fetchAllSubscribersForCsv(
  admin: { from: (table: string) => unknown },
  storeId: string
): Promise<{ rows: SubscriberCsvRow[] } | { error: true }> {
  const rows: SubscriberCsvRow[] = [];
  for (let from = 0; ; from += CSV_PAGE_SIZE) {
    const q = (admin.from("newsletter_subscribers") as RangeQuery)
      .select("email, consented_at, source_page, consent_text")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    const { data, error } = await q.range(from, from + CSV_PAGE_SIZE - 1);
    if (error) return { error: true };
    rows.push(...((data ?? []) as SubscriberCsvRow[]));
    if (!data || data.length < CSV_PAGE_SIZE) break;
  }
  return { rows };
}
