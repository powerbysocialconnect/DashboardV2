import { getPlan } from "@/lib/billing/plans";

/**
 * Entry websites (3 pages) show projects as pictures on the Work page only; project pages
 * (/work/<slug>) start from the next plan up. Same rule as the Portfolio theme (isEntry).
 */
export function projectPagesAllowed(planName: string | null | undefined, isSiteMode: boolean): boolean {
  if (!isSiteMode) return true;
  const maxPages = getPlan(planName).maxPages;
  return !(maxPages !== null && maxPages !== undefined && maxPages <= 3);
}
