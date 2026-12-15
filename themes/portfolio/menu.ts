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

/**
 * Pages the owner added (Online Store > Pages, or "Add page" in the theme editor) and put in the
 * header menu. They follow the theme's own five links. A page whose address is one of the theme's
 * pages, or that has no address, is skipped so nothing shows twice.
 */
export function ownerHeaderLinks(
  headerPages: ReadonlyArray<{ title?: string; slug?: string; href?: string }> | undefined,
  themeSlugs: readonly string[]
): Array<{ key: string; label: string; path: string }> {
  const seen = new Set<string>(themeSlugs);
  const out: Array<{ key: string; label: string; path: string }> = [];
  for (const p of headerPages ?? []) {
    const slug = String(p?.slug || "").replace(/^\/+/, "");
    const label = String(p?.title || "").trim();
    if (!slug || !label || seen.has(slug) || !/^[a-z0-9-]+$/.test(slug)) continue;
    seen.add(slug);
    out.push({ key: `owner:${slug}`, label, path: `/${slug}` });
  }
  return out;
}
