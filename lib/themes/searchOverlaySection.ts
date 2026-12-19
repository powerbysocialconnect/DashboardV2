import type { ThemeSectionDefinition } from "@/lib/themes/types";

/**
 * Settings of the instant search overlay (components/themes/streetwear-kit/InstantSearch).
 * The sample chips are demo words: a live store shows them only once the owner types their own.
 */
export function searchOverlaySection(popularSearches: string[]): ThemeSectionDefinition {
  return {
    id: "search_overlay",
    type: "search_overlay",
    label: "Search window",
    description: "The window that opens from the search icon",
    supportsToggle: false,
    reorderable: false,
    fields: [
      { key: "title", label: "Title", type: "text", defaultValue: "Search" },
      { key: "popularHeading", label: "Popular searches heading", type: "text", defaultValue: "Popular searches" },
      {
        key: "popular",
        label: "Popular searches, separated by commas",
        type: "text",
        defaultValue: popularSearches.join(", "),
        isDemo: true,
        isSample: true,
      },
      { key: "categoriesHeading", label: "Heading when there are no popular searches", type: "text", defaultValue: "Shop by category" },
      { key: "emptyHint", label: "Line under no matches", type: "text", defaultValue: "Try a product name or a broader search." },
    ],
  };
}
