import { getPlan } from "@/lib/billing/plans";

/**
 * Whether a plan includes the blog (founder, 15 Dec 2026). Every website theme works on every
 * website plan, but the blog parts (the Blog page, its menu link, the Latest posts section) only
 * show on a plan with the blog: Website + Blog and the bigger bundles, Pro Website and Custom.
 * A plain website plan never shows them.
 */
export function planHasBlog(planName: string | null | undefined): boolean {
  return Boolean(getPlan(planName).features?.blogSupport);
}
