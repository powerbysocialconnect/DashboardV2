/**
 * Live-store link rules: which home sections really render, whether the store runs a
 * real sale, and which menu links lead somewhere. Links that would lead nowhere are
 * hidden on a live store (the demo and the editor preview keep every sample link).
 * Plain TypeScript (no React) so unit tests can load it.
 */
import { getEffectivePrice } from "@/lib/commerce/pricing";
import { isSamplePlaceholder, resolveSampleLink, type StorePageRef } from "@/lib/themes/samplePageLinks";

const str = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : value == null ? fallback : String(value);
const list = <T = Record<string, any>>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** Store page that lists every product with a compare-at price above its price. */
export const BK_SALE_PATH = "/collections/sale";

/**
 * A real markdown, by the same rule that prices the product page and the checkout
 * (getEffectivePrice): the product, or any of its active variants, has a compare-at price
 * above its selling price, or a scheduled sale price that is running right now. A variant
 * without its own price sells at the product price; the sale window is the product's.
 */
export function isOnSale(product: any, now: Date = new Date()): boolean {
  if (!product) return false;
  const window = { sale_starts_at: product.sale_starts_at ?? null, sale_ends_at: product.sale_ends_at ?? null };
  if (getEffectivePrice({ price: product.price, compare_at_price: product.compare_at_price, sale_price: product.sale_price, ...window }, now).onSale) return true;
  return list(product.product_variants).some(
    (v: any) =>
      v &&
      v.active !== false &&
      getEffectivePrice(
        // a variant without its own compare-at price falls back to the product's
        { price: v.price ?? product.price, compare_at_price: v.compare_at_price ?? product.compare_at_price, sale_price: v.sale_price, ...window },
        now
      ).onSale
  );
}

/**
 * The theme's sample offer tabs, exactly as shipped (label and "/#sale" target). They claim
 * an offer the store may not run, so on a live store "Sale" opens the sale page only while a
 * product is discounted and "Promotions" / "Customer Days" stay demo-only. Any other link,
 * including an owner's own tab to "/#sale", is judged by its target alone.
 */
const SAMPLE_OFFER_TABS = new Set(["Sale", "Promotions", "Customer Days"]);
const isSampleOfferTab = (label: string, rawUrl: string) =>
  SAMPLE_OFFER_TABS.has(label) && (rawUrl === "/#sale" || rawUrl === "#sale");

export interface BkLinkContext {
  /** Home anchors that render; null = not known yet (anchor links stay). */
  anchors: ReadonlySet<string> | null;
  /** The store's published header and footer pages. */
  pages: StorePageRef[];
  /** True when at least one active product is discounted; null = not known yet. */
  hasSale: boolean | null;
}

/**
 * Where a link goes on a live store, or null when it would lead nowhere (hide it):
 * - a sample "/#footer" link with no store page of the same name;
 * - the sample "Sale" tab while the store has no discounted product (with one, it opens
 *   the sale page); the sample "Promotions" / "Customer Days" tabs always;
 * - a link to the sale page while no product is discounted;
 * - a "/#anchor" jump to a home section that is off or empty.
 * Any other link (the owner's own) is returned unchanged.
 */
export function liveLinkTarget(link: { label?: unknown; url?: unknown }, ctx: BkLinkContext): string | null {
  const label = str(link.label).trim();
  const rawUrl = str(link.url).trim();
  if (isSampleOfferTab(label, rawUrl)) return label === "Sale" && ctx.hasSale === true ? BK_SALE_PATH : null;
  const url = resolveSampleLink({ label, url: rawUrl }, ctx.pages).trim();
  if (isSamplePlaceholder(url)) return null;
  const hash = url.startsWith("/#") ? url.slice(1) : url.startsWith("#") ? url : "";
  if ((url === BK_SALE_PATH || url.startsWith(`${BK_SALE_PATH}?`)) && ctx.hasSale === false) return null;
  if (hash && /^#[^/?\s]+$/.test(hash) && ctx.anchors && !ctx.anchors.has(hash.slice(1))) return null;
  return url;
}

/** Products for a shelf: latest (with offset), a collection, or hand-picked. */
export function pickProducts(
  products: any[],
  opts: { source?: unknown; categoryId?: unknown; productIds?: unknown; offset?: unknown; limit?: unknown; repeatWhenShort?: boolean }
): any[] {
  const all = Array.isArray(products) ? products : [];
  const limit = Math.max(1, Number(opts.limit) || 4);
  const source = str(opts.source, "latest");
  const ids = list<string>(opts.productIds).filter((id) => typeof id === "string");
  if (source === "manual" && ids.length > 0) {
    const byId = new Map(all.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter(Boolean).slice(0, limit);
  }
  const categoryId = str(opts.categoryId);
  if (source === "category" && categoryId) {
    return all
      .filter(
        (p) =>
          p.category_id === categoryId ||
          (Array.isArray(p.product_categories) &&
            p.product_categories.some((pc: any) => pc?.category_id === categoryId))
      )
      .slice(0, limit);
  }
  const offset = Math.max(0, Number(opts.offset) || 0);
  const slice = all.slice(offset, offset + limit);
  // Small catalogues: fall back to the first products rather than an empty shelf.
  if (slice.length > 0) return slice;
  return opts.repeatWhenShort === false ? [] : all.slice(0, limit);
}

/**
 * Anchor ids rendered on the home page. A section counts when it is on and has
 * something to show: brand strip and countdown banners need items, product shelves
 * need products (`products` null = list not known, shelves count). The footer is
 * always drawn.
 */
export function renderedAnchors(sections: any[], products: any[] | null): Set<string> {
  const out = new Set<string>();
  for (const s of Array.isArray(sections) ? sections : []) {
    if (!s || typeof s !== "object") continue;
    const id = str(s.anchorId).replace(/^#/, "").trim();
    if (!id) continue;
    if (s.type === "footer") {
      out.add(id);
      continue;
    }
    if (s.enabled === false) continue;
    if (s.type === "bk_pairings") continue; // product page only
    if ((s.type === "bk_brand_strip" || s.type === "bk_countdown_banners") && list(s.items).length === 0) continue;
    if (s.type === "bk_product_shelf" && products && pickProducts(products, { ...s, repeatWhenShort: false }).length === 0) continue;
    out.add(id);
  }
  return out;
}
