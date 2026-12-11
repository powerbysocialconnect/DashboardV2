/**
 * Live-store standard for this theme (founder rule, 11 Dec): on a real store there are no
 * fake delivery, returns, press, review or app claims and no dead links. The theme demo
 * (isPreview) keeps every sample. Owner-edited values always render: only values that still
 * equal the shipped sample are hidden. Pure functions, so they can be unit tested.
 */
import { findStorePageFor, type StorePageRef } from "@/lib/themes/samplePageLinks";

export interface LiveSample {
  announcementTexts: string[];
  featureItems: { title: string; subtitle?: string }[];
  socialImages: string[];
  bannerSubheadings: string[];
}

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const same = (a: unknown, b: unknown) => norm(a) === norm(b);

function isSampleFeature(item: any, sample: LiveSample): boolean {
  return sample.featureItems.some((s) => same(s.title, item?.title) && same(s.subtitle ?? "", item?.subtitle ?? ""));
}

/** Sections a live store should draw. The demo and the editor preview get them unchanged. */
export function applyLiveSections(sections: any[], sample: LiveSample, isPreview: boolean): any[] {
  if (isPreview || !Array.isArray(sections)) return sections;
  return sections.map((s) => {
    if (!s || s.enabled === false) return s;
    switch (s.type) {
      case "announcement_bar": {
        const text = norm(s.text);
        // The sample delivery claim is hidden; the demo keeps it.
        if (sample.announcementTexts.some((t) => same(t, text))) return { ...s, enabled: false };
        // Empty and linkless draws nothing. A link-only bar is not a claim and stays.
        const hasLink = Boolean(norm(s.linkUrl) && norm(s.linkLabel));
        return !text && !hasLink ? { ...s, enabled: false } : s;
      }
      case "service_features": {
        const items = (Array.isArray(s.items) ? s.items : []).filter((i: any) => !isSampleFeature(i, sample));
        return items.length === 0 ? { ...s, enabled: false, items } : { ...s, items };
      }
      case "social_grid":
      case "social_gallery": {
        const next = { ...s };
        let any = false;
        for (let n = 1; n <= 12; n++) {
          const key = `image${n}`;
          if (!(key in next)) continue;
          if (!next[key] || sample.socialImages.includes(next[key])) next[key] = "";
          else any = true;
        }
        return any ? next : { ...next, enabled: false };
      }
      case "logo_cloud": {
        const logos = Array.isArray(s.logos) ? s.logos.filter((l: any) => l?.name || l?.image) : [];
        return logos.length === 0 ? { ...s, enabled: false, logos } : { ...s, logos };
      }
      case "promotional_banner":
        return sample.bannerSubheadings.some((t) => same(t, s.description)) ? { ...s, description: "" } : s;
      default:
        return s;
    }
  });
}

/** Bag and product-page promises are off on a live store until the owner switches them on. */
export function applyLiveSettings(settings: Record<string, unknown> | undefined, isPreview: boolean): Record<string, unknown> | undefined {
  if (isPreview) return settings;
  const cart = (settings?.cartDrawer ?? settings?.cart ?? {}) as Record<string, unknown>;
  const pdp = (settings?.productPage ?? {}) as Record<string, unknown>;
  return {
    ...(settings ?? {}),
    // Keep the bar available: the sample amount is zeroed so only a real free-over shipping
    // rate (or an owner-chosen "theme" threshold) ever drives it.
    cartDrawer: cart.freeDeliverySource === "theme" ? cart : { ...cart, freeDeliveryThreshold: 0 },
    productPage: { trustRowEnabled: false, ...pdp },
  };
}

export interface FooterLink {
  label: string;
  href: string;
}

const ALWAYS_REAL = /^(https?:|mailto:|tel:)/i;
/** Shop routes that exist for every shop (app/store/[subdomain]); a site-mode store has none. */
const SHOP_ROUTES = /^\/(cart|wishlist|product\/[^/?#]+)(\/|$|\?|#)/i;
const COLLECTION = /^\/collections\/([^/?#]+)\/?([?#].*)?$/i;

/** What the footer needs to know about the store to tell a real shop link from a dead one. */
export interface LiveLinkContext {
  isSiteMode?: boolean;
  /** Slugs of the store's own categories (each has a /collections/<slug> page). */
  categorySlugs?: string[];
  /** The store has at least one product on sale, so the built-in /collections/sale exists. */
  hasSale?: boolean;
}

/** Same test as the built-in sale page (app/store/[subdomain]/collections/[collection]). */
export function hasSaleProduct(products: unknown[] | undefined): boolean {
  return (products ?? []).some((p: any) => Number(p?.compare_at_price) > Number(p?.price));
}

function isLiveShopRoute(href: string, ctx: LiveLinkContext): boolean {
  if (ctx.isSiteMode) return false;
  if (SHOP_ROUTES.test(href)) return true;
  const m = href.match(COLLECTION);
  if (!m) return false; // bare /collections, /products, /search: no such page
  const handle = decodeURIComponent(m[1]).toLowerCase();
  if (handle === "all") return true;
  if ((ctx.categorySlugs ?? []).some((s) => norm(s) === handle)) return true;
  return handle === "sale" && Boolean(ctx.hasSale);
}

/**
 * A footer link survives on a live store when it opens something that exists: a web link,
 * a real shop route, or a store page. A sample link whose label matches a store page
 * ("Contact") is pointed at that page; one that matches nothing is dropped.
 */
const words = (v: string) => ` ${v.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** "Contact" also finds a page called "Contact us"; "Privacy" finds "Privacy Policy". */
function looseStorePage(label: string, pages: StorePageRef[]): StorePageRef | null {
  const l = words(label);
  if (l.trim().length < 4) return null;
  return pages.find((p) => p?.slug && (words(p.title ?? "").includes(l) || words(p.slug).includes(l))) ?? null;
}

export function liveFooterLink(link: FooterLink, pages: StorePageRef[], ctx: LiveLinkContext = {}): FooterLink | null {
  const href = (link.href || "").trim();
  if (ALWAYS_REAL.test(href) || href === "/" || isLiveShopRoute(href, ctx)) return link;
  const slug = href.replace(/^\/+/, "").split(/[?#]/)[0];
  if (slug && pages.some((p) => p.slug === slug)) return link;
  const page = findStorePageFor(link.label, pages) ?? looseStorePage(link.label, pages);
  return page ? { label: link.label, href: `/${page.slug}` } : null;
}

export function liveFooterColumns<T extends { links: FooterLink[] }>(
  columns: T[],
  pages: StorePageRef[],
  isPreview: boolean,
  ctx: LiveLinkContext = {}
): T[] {
  if (isPreview) return columns;
  return columns
    .map((c) => ({ ...c, links: c.links.map((l) => liveFooterLink(l, pages, ctx)).filter((l): l is FooterLink => !!l) }) as T)
    .filter((c) => c.links.length > 0);
}

/**
 * Every published footer page appears once, even when no sample column links to it: pages with
 * no link yet go in one extra column (no heading). Preview keeps the sample columns as they are.
 */
export function appendUnlinkedFooterPages<T extends { title?: string; links: FooterLink[] }>(
  columns: T[],
  footerPages: { title?: string; slug?: string }[] | undefined
): (T | { title?: string; links: FooterLink[] })[] {
  const key = (href: string) => `/${href.trim().split(/[?#]/)[0].replace(/^\/+|\/+$/g, "").toLowerCase()}`;
  const linked = new Set(columns.flatMap((c) => c.links.map((l) => key(l.href))));
  const extra: FooterLink[] = [];
  for (const page of footerPages ?? []) {
    if (!page?.slug) continue;
    const href = `/${page.slug.replace(/^\/+/, "")}`;
    if (linked.has(key(href))) continue;
    linked.add(key(href));
    extra.push({ label: page.title || page.slug, href });
  }
  return extra.length ? [...columns, { links: extra }] : columns;
}

/** Sample footer text the live store should not show (e.g. a sample tagline). */
export function liveText(value: unknown, sampleValues: string[], isPreview: boolean): string {
  const v = String(value ?? "");
  if (isPreview) return v;
  return sampleValues.some((s) => same(s, v)) ? "" : v;
}

/**
 * A category with no photo of its own borrows the photo of its first product, so the
 * category grid shows pictures instead of flat colour boxes. An uploaded category image wins.
 */
const productPhoto = (p: any): string =>
  p?.image_url ||
  (Array.isArray(p?.image_urls) ? p.image_urls.find((u: unknown) => typeof u === "string" && u) : "") ||
  (Array.isArray(p?.images) ? p.images.find((u: unknown) => typeof u === "string" && u) : "") ||
  "";

export function withCategoryImages<C extends { id?: string; image_url?: string | null }>(categories: C[], products: any[]): C[] {
  if (!Array.isArray(categories) || !Array.isArray(products)) return categories;
  return categories.map((c) => {
    if (c.image_url) return c;
    const hit = products.find(
      (p) =>
        productPhoto(p) &&
        (p.category_id === c.id ||
          (Array.isArray(p.product_categories) && p.product_categories.some((pc: any) => pc?.category_id === c.id)))
    );
    return hit ? { ...c, image_url: productPhoto(hit) } : c;
  });
}

/**
 * Categories a live store should draw: real ones with a photo of their own or of their first
 * product. A category with no picture would render as a flat colour box, so it waits until the
 * owner uploads one. The demo and the editor preview keep every sample category.
 */
export function liveReadyCategories<C extends { id?: string; image_url?: string | null }>(
  categories: C[],
  products: any[],
  isPreview: boolean
): C[] {
  const withImages = withCategoryImages(categories, products);
  if (isPreview) return withImages;
  return withImages.filter((c) => Boolean(c.image_url));
}
