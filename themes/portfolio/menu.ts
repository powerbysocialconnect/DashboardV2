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

/**
 * The Home About button. When the About page is not available it falls back to Contact and uses the
 * contact wording, so a "Read more" button never opens the contact form. Hidden when neither page exists.
 */
export function aboutButton(opts: {
  aboutHref: string;
  contactHref: string;
  label: string;
  contactLabel: string;
}): { href: string; label: string } | null {
  if (opts.aboutHref) return { href: opts.aboutHref, label: opts.label };
  if (opts.contactHref) return { href: opts.contactHref, label: opts.contactLabel };
  return null;
}
