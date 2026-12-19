/**
 * What a store already shows in its header or footer, as menu items.
 *
 * Some themes swap their own links for the owner's menu the moment one exists (Beauty Klub
 * replaces its category row and its first footer column; Northform's header falls back to the
 * footer pages). So the first real menu starts with exactly what the visitor sees today,
 * and creating it never makes a link disappear.
 *
 * Pure TypeScript (no Supabase, no React) so unit tests can load it.
 */
import { isSafeLinkUrl } from "@/lib/themes/linkValue";
import { isOnSale, liveLinkTarget, renderedAnchors } from "@/themes/beauty-klub/homeAnchors";
import { pickLegacyPages, type LegacyFlaggedPage } from "@/lib/menus/resolveStoreMenus";

export interface SeedItem {
  label: string;
  link_type: "page" | "category" | "custom";
  target_id: string | null;
  target_url: string | null;
  open_in_new_tab: boolean;
}

export interface SeedCategory {
  id: string;
  slug?: string | null;
  active?: boolean | null;
}

const MAX_ITEMS = 50;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Menu items for the pages flagged for this place today (published only, saved order). Same rule as the storefront fallback. */
export function seedItemsFromPages(pages: LegacyFlaggedPage[], location: "header" | "footer"): SeedItem[] {
  return pickLegacyPages(pages, location).map((p) => ({
    label: p.title,
    link_type: "page" as const,
    target_id: p.id,
    target_url: null,
    open_in_new_tab: false,
  }));
}

/** One theme link that leads somewhere, as a menu item: a page or category when it matches one, else a web address. */
function targetToItem(label: string, target: string, pages: LegacyFlaggedPage[], categories: SeedCategory[]): SeedItem | null {
  const path = target.split("?")[0];
  const cat = /^\/collections\/([^/#]+)\/?$/.exec(path);
  if (cat) {
    const match = categories.find((c) => c.slug === cat[1] && c.active !== false);
    if (match) return { label, link_type: "category", target_id: match.id, target_url: null, open_in_new_tab: false };
  }
  const page = /^\/([^/#?]+)\/?$/.exec(path);
  if (page) {
    const match = pages.find((p) => p.slug === page[1]);
    if (match) return { label, link_type: "page", target_id: match.id, target_url: null, open_in_new_tab: false };
  }
  if (!target || !isSafeLinkUrl(target)) return null;
  return { label, link_type: "custom", target_id: null, target_url: target, open_in_new_tab: false };
}

export interface ThemeSeedInput {
  location: "header" | "footer";
  themeCode: string | null;
  /** Published pages with their old header/footer flags. */
  pages: LegacyFlaggedPage[];
  /** The theme's own sections as the storefront draws them. */
  sections: any[];
  /** Live products (with variants) or null when not known. */
  products: any[] | null;
  /** Sale answer from a query over ALL products; undefined = work it out from `products`. */
  hasSale?: boolean | null;
  categories: SeedCategory[];
}

/** Beauty Klub: its category row (header) or first footer column, as the live store shows them. */
function beautyKlubThemeLinks(input: ThemeSeedInput): SeedItem[] {
  const sections = Array.isArray(input.sections) ? input.sections : [];
  const section =
    input.location === "header"
      ? sections.find((s) => s && (s.type === "bk_category_nav" || s.id === "bk_category_nav"))
      : sections.find((s) => s && (s.type === "footer" || s.id === "footer"));
  if (!section || section.enabled === false) return [];
  const raw = input.location === "header" ? section.items : section.menu1Links;
  const links = (Array.isArray(raw) ? raw : []).filter((l) => l && str(l.label));
  const ctx = {
    anchors: renderedAnchors(sections, input.products),
    pages: input.pages.map((p) => ({ title: p.title, slug: p.slug })),
    hasSale: input.hasSale !== undefined ? input.hasSale : input.products ? input.products.some((p) => isOnSale(p)) : null,
  };
  const out: SeedItem[] = [];
  for (const l of links) {
    const label = str(l.label);
    const target = liveLinkTarget({ label, url: str(l.url) }, ctx);
    if (!target) continue;
    const item = targetToItem(label, target, input.pages, input.categories);
    if (item) out.push(item);
  }
  return out;
}

/**
 * The menu items that match what the store shows in this place right now.
 * Flagged published pages win (every theme draws them); otherwise the theme's own links
 * where the theme gives way to a menu; otherwise nothing.
 */
export function chooseSeedItems(input: ThemeSeedInput): SeedItem[] {
  const fromPages = seedItemsFromPages(input.pages, input.location);
  if (fromPages.length > 0) return fromPages.slice(0, MAX_ITEMS);
  if (input.themeCode === "beauty-klub") return beautyKlubThemeLinks(input).slice(0, MAX_ITEMS);
  // Northform draws its footer pages in the header when no page is flagged for the header.
  if (input.themeCode === "northform" && input.location === "header") {
    return seedItemsFromPages(input.pages, "footer").slice(0, MAX_ITEMS);
  }
  return [];
}
