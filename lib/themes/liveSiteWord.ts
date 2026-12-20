import { STALL_THEME_CODES } from "@/lib/billing/plans";

/** Stall themes call the live page a "stall"; every other theme keeps "store". */
export function liveSiteNoun(themeCode: string | null | undefined): "stall" | "store" {
  return themeCode && STALL_THEME_CODES.has(themeCode) ? "stall" : "store";
}

/** Owner-facing text: "live store" becomes "live stall" on stall themes only. */
export function liveSiteWords(text: string, themeCode: string | null | undefined): string {
  if (liveSiteNoun(themeCode) === "store") return text;
  return text.replace(/live store/g, "live stall").replace(/Live store/g, "Live stall");
}
