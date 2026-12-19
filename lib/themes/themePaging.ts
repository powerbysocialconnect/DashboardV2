/** Number of theme cards shown on one page of Dashboard > Theme & Design. */
export const THEMES_PER_PAGE = 5;

/** Pages needed for `total` items. Always at least 1, so an empty list still has a page. */
export function getPageCount(total: number, perPage: number = THEMES_PER_PAGE): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** Clamp a requested page (1-based) into the valid range. Bad input falls back to page 1. */
export function clampPage(page: number, total: number, perPage: number = THEMES_PER_PAGE): number {
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), getPageCount(total, perPage));
}

/** Items on one page (1-based page number, clamped into range). */
export function pageSlice<T>(items: T[], page: number, perPage: number = THEMES_PER_PAGE): T[] {
  const current = clampPage(page, items.length, perPage);
  const start = (current - 1) * perPage;
  return items.slice(start, start + perPage);
}

/** Page (1-based) that holds the item at `index`. */
export function pageOfIndex(index: number, perPage: number = THEMES_PER_PAGE): number {
  return Math.floor(Math.max(0, index) / perPage) + 1;
}

/** Page (1-based) that holds `code`. Unknown code falls back to page 1. */
export function pageForCode(codes: string[], code: string, perPage: number = THEMES_PER_PAGE): number {
  const index = codes.indexOf(code);
  return index < 0 ? 1 : pageOfIndex(index, perPage);
}
