/**
 * Live-store link rules: which home sections really render, whether the store runs a
 * real sale, and which menu links lead somewhere. Links that would lead nowhere are
 * hidden on a live store (the demo and the editor preview keep every sample link).
 * Plain TypeScript (no React) so unit tests can load it.
 */
import { isSamplePlaceholder, resolveSampleLink, type StorePageRef } from "@/lib/themes/samplePageLinks";

const str = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : value == null ? fallback : String(value);
const list = <T = Record<string, any>>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** Store page that lists every product with a compare-at price above its price. */
export const BK_SALE_PATH = "/collections/sale";

/** A real markdown: compare-at price above the selling price. */
export function isOnSale(product: any): boolean {
  const compare = Number(product?.compare_at_price);
  const price = Number(product?.price);
  return product?.compare_at_price != null && Number.isFinite(compare) && Number.isFinite(price) && compare > price;
}

/** Sample offer tabs: they point at the "/#sale" banners and claim an offer the store may not run. */
const SAMPLE_OFFER_LABELS = new Set(["sale", "promotions", "customer days"]);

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
 * - a "/#anchor" jump to a home section that is off or empty.
 * Any other link (the owner's own) is returned unchanged.
 */
export function liveLinkTarget(link: { label?: unknown; url?: unknown }, ctx: BkLinkContext): string | null {
  const label = str(link.label).trim();
  const url = resolveSampleLink({ label, url: str(link.url).trim() }, ctx.pages).trim();
  if (isSamplePlaceholder(url)) return null;
  const hash = url.startsWith("/#") ? url.slice(1) : url.startsWith("#") ? url : "";
  const key = label.toLowerCase();
  if (hash === "#sale" && SAMPLE_OFFER_LABELS.has(key)) return key === "sale" && ctx.hasSale === true ? BK_SALE_PATH : null;
  if ((url === BK_SALE_PATH || url.startsWith(`${BK_SALE_PATH}?`)) && ctx.hasSale === false) return null;
  if (hash && /^#[^/?\s]+$/.test(hash) && ctx.anchors && !ctx.anchors.has(hash.slice(1))) return null;
  return url;
}

/** Products for a shelf: latest (with offset), a collection, or hand-picked. */
export function pickProducts(
  products: any[],
  opts: { source?: unknown; categoryId?: unknown; productIds?: unknown; offset?: unknown; limit?: unknown }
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
  return slice.length > 0 ? slice : all.slice(0, limit);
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
    if (s.type === "bk_product_shelf" && products && pickProducts(products, s).length === 0) continue;
    out.add(id);
  }
  return out;
}
