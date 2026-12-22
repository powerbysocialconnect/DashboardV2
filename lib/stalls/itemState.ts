/** Stock at or under this count shows "Low stock" in the owner dashboard. */
export const LOW_STOCK = 3;

export interface StockCounts {
  total: number;
  onSale: number;
  low: number;
  sold: number;
  draft: number;
}

/** One bucket per item: a draft stays a draft even with no stock left; "on sale" means more than LOW_STOCK left. */
export function countStallItemStock(items: ReadonlyArray<{ status: string; stock: number }>): StockCounts {
  const out: StockCounts = { total: items.length, onSale: 0, low: 0, sold: 0, draft: 0 };
  for (const item of items) {
    if (item.status !== "active") out.draft += 1;
    else if (item.stock <= 0) out.sold += 1;
    else if (item.stock <= LOW_STOCK) out.low += 1;
    else out.onSale += 1;
  }
  return out;
}
