/**
 * Which themes draw a store page themselves, readable on the server so the route knows
 * what to load. The matching views are passed by the theme's Layout.tsx.
 */
import type { PageViewData } from "@/components/themes/shared/pageViews";

const OWN_PAGE_VIEWS: Record<string, readonly (keyof PageViewData)[]> = {
  repvale: ["collection", "product", "journal", "post", "story", "contact"],
  pegandgable: ["collection", "product", "journal", "post", "story", "contact"],
  lucintric: ["collection", "product", "journal", "post", "story", "contact"],
  "she-like": ["collection", "product"],
  stillblock: ["collection", "product"],
  kerbline: ["collection", "product", "journal", "post"],
  overprint: ["collection", "product", "wishlist"],
  "it-girl": ["product"],
  "onyx-row": ["collection", "product", "journal", "wishlist"],
  lacelle: ["collection", "product", "wishlist", "journal", "post"],
  "fresh-and-fit": ["collection", "product", "wishlist"],
  zurea: ["collection", "product", "wishlist", "cart"],
  "dewe-skin": ["collection", "product", "wishlist"],
  "crown-and-satin": ["collection", "product", "wishlist", "cart"],
};

export const themeDrawsPage = (themeCode: string | null | undefined, view: keyof PageViewData): boolean =>
  Boolean(OWN_PAGE_VIEWS[String(themeCode ?? "")]?.includes(view));
