/** Stall order money that has not reached the seller and is not settled: the seller must be able to see it. */
export const OPEN_PAYOUT_STATUSES = ["held", "releasing", "frozen", "disputed"];

/**
 * The status screens show. A lost bank dispute stays 'disputed' in the database, so it is blocked like any
 * other dispute, but it is finished: screens call it lost and leave it out of what is still waiting.
 * Queries for waiting money add `.is("lost_dispute_id", null)`.
 */
export const shownPayoutStatus = <T extends string | null | undefined>(order: {
  payout_status: T;
  lost_dispute_id?: string | null;
}): T | "dispute_lost" => (order.payout_status === "disputed" && order.lost_dispute_id ? "dispute_lost" : order.payout_status);

/**
 * Reads every row of a query, a page at a time, because one Supabase read stops at 1000 rows.
 * The query needs a stable order. Stops on an empty page, so a lower server cap cannot cut it short.
 */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<{ data: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    if (error) return { data: rows, error };
    if (!data?.length) return { data: rows, error: null };
    rows.push(...data);
  }
}
