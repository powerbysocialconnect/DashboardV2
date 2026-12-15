export type MenuKey = "home" | "about" | "services" | "work" | "contact";

/** Entry Website: 3 pages (Home, Work, Contact). Bigger plans show all five menu pages. */
export const ENTRY_PAGES: MenuKey[] = ["home", "work", "contact"];

/**
 * Whether a menu page may be shown or linked: the plan allows it and the store has it published.
 * The editor preview has no real pages, so it shows them all.
 */
export function pageAvailable(
  key: MenuKey,
  { isEntry, isPreview, published }: { isEntry: boolean; isPreview: boolean; published: ReadonlySet<string> }
): boolean {
  if (isEntry && !ENTRY_PAGES.includes(key)) return false;
  return key === "home" || isPreview || published.has(key);
}
