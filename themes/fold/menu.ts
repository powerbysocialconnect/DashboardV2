import type { MenuPageInput } from "@/lib/themes/websiteMenu";
import { isBookPath } from "@/lib/bookings/live";

export type FoldMenuKey = "home" | "menu" | "about" | "visit" | "contact" | "blog" | "book";

export const ENTRY_PAGES: FoldMenuKey[] = ["home", "menu", "contact"];

export function pageAvailable(
  key: FoldMenuKey,
  {
    isEntry,
    isPreview,
    published,
    blog = false,
    book = false,
  }: { isEntry: boolean; isPreview: boolean; published: ReadonlySet<string>; blog?: boolean; book?: boolean }
): boolean {
  if (key === "book") return Boolean(book);
  if (isEntry && !ENTRY_PAGES.includes(key)) return false;
  if (key === "blog" && !blog) return false;
  return key === "home" || isPreview || published.has(key);
}

/** The name of the owner's own top-level /book link from Dashboard > Menus. Fold shows no dropdown links from Menus. */
export function savedBookLabel(headerPages: ReadonlyArray<MenuPageInput> | undefined): string {
  for (const p of headerPages ?? []) {
    const slug = String(p?.slug || "").replace(/^\/+/, "").toLowerCase();
    if (slug === "book" || isBookPath(p?.href)) return String(p?.title || "").trim();
  }
  return "";
}

type FoldHeaderWords = { navBook?: unknown; navVisit?: unknown; ctaLabel?: unknown; ctaUrl?: unknown };

/**
 * Where the header shows the one link to the booking page.
 * - "none": bookings are off, the name was cleared, or the owner's header button already opens /book
 *   and they have no /book link of their own in the menu.
 * - "button": the "Book a table" button is untouched, so it becomes the booking link. Fold would otherwise show two.
 * - "nav": the owner changed that button, so it stays as saved and the link sits in the menu. A /book
 *   link the owner saved in the menu always stays, also beside a button that opens /book.
 */
export function bookLinkPlace(
  header: FoldHeaderWords,
  defaults: FoldHeaderWords,
  { live, headerPages }: { live: boolean; headerPages?: ReadonlyArray<MenuPageInput> }
): { place: "none" | "button" | "nav"; label: string } {
  const text = (v: unknown) => String(v ?? "").trim();
  const name = text(header.navBook);
  const saved = savedBookLabel(headerPages);
  const label = name && name !== text(defaults.navBook) ? name : saved || name;
  if (!live || !label) return { place: "none", label: "" };
  if (isBookPath(text(header.ctaUrl))) {
    // The button takes the Visit name when it has none of its own; with neither it does not show.
    const buttonShows = Boolean(text(header.ctaLabel) || text(header.navVisit));
    return saved || !buttonShows ? { place: "nav", label } : { place: "none", label: "" };
  }
  const untouched =
    text(header.ctaUrl) === text(defaults.ctaUrl) && text(header.ctaLabel) === text(defaults.ctaLabel);
  return { place: untouched ? "button" : "nav", label };
}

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

export type { MenuPageInput };
