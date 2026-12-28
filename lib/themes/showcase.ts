import type { ThemeFixtureData } from "@/tests/themes/fixture";
import type { PostSummary } from "@/lib/blog/loadPosts";
import type { NavPage } from "@/components/themes/shared/NavSidebar";

/**
 * Showcase data for a theme's picker screenshot (`preview.png`).
 * Used only by `/theme-preview/<code>?showcase=1` (dev/admin only) to render the theme with its own
 * demo brand and photos instead of the grey sample-store fixture.
 */
export interface ShowcaseProduct {
  name: string;
  /** Price in whole currency units. */
  price: number;
  compareAtPrice?: number;
  /** Public path of the product photo, e.g. `/themes/glowing/product-1.jpg`. */
  image: string;
  /** Optional extra gallery photos shown after `image` on the product page. */
  gallery?: string[];
  description?: string;
  /** Extra product data, e.g. size options and variants. */
  extra?: Record<string, unknown>;
}

export interface ShowcaseCategory {
  name: string;
  image: string;
}

export interface ThemeShowcase {
  storeName: string;
  products: ShowcaseProduct[];
  categories?: ShowcaseCategory[];
  /** Section setting overrides applied on top of the theme defaults (keyed by section id). */
  sections?: Record<string, Record<string, unknown>>;
  /**
   * Store social links for the demo brand. Default: none, like a new store, so the
   * demo shows the theme's own sample links instead of the grey fixture's accounts.
   */
  socialLinks?: Record<string, string>;
  /** A demo menu (with submenus); default: the fixture's flat one. */
  headerPages?: NavPage[];
  /** The pages the footer lists; default: the fixture's. An empty list is a new store without any. */
  footerPages?: NavPage[];
  /** Demo blog posts, for a theme with a "Latest posts" section. */
  posts?: PostSummary[];
  /** Demo owner pages, shown at ?page=<name> on the theme preview. */
  demoPages?: Record<string, Record<string, unknown>[]>;
  /** Show this demo on the plain theme preview too, not only with ?showcase=1. */
  byDefault?: boolean;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The product page's product with its category names joined on, as a live store loads it. */
export function withCategoryNames(product: any, categories: Array<{ id: string; name: string }> | null | undefined): any {
  if (!product || product.categories?.name) return product;
  const nameOf = (id: unknown) => categories?.find((c) => c.id === id)?.name;
  const links = Array.isArray(product.product_categories) ? product.product_categories : [];
  if (links.length > 0) {
    return {
      ...product,
      product_categories: links.map((link: any) =>
        link.categories?.name ? link : { ...link, categories: { name: nameOf(link.category_id) } }
      ),
    };
  }
  const name = nameOf(product.category_id);
  return name ? { ...product, categories: { name } } : product;
}

/** Replaces the store name, products and categories of a base fixture with showcase data. */
export function applyShowcase(base: ThemeFixtureData, showcase: ThemeShowcase): ThemeFixtureData {
  const categories = (showcase.categories ?? []).map((category, idx) => ({
    id: `showcase-cat-${idx + 1}`,
    name: category.name,
    slug: slugify(category.name),
    image_url: category.image,
  }));

  const products = showcase.products.map((product, idx) => ({
    id: `showcase-prod-${idx + 1}`,
    store_id: base.store.id,
    name: product.name,
    description: product.description ?? "",
    price: product.price,
    compare_at_price: product.compareAtPrice ?? null,
    stock: 10,
    image_urls: [product.image, ...(product.gallery ?? [])],
    images: [product.image, ...(product.gallery ?? [])],
    category_id: categories.length > 0 ? categories[idx % categories.length].id : null,
    is_active: true,
    ...product.extra,
  }));

  return {
    ...base,
    // isShowcase: the public demo, which shows only what a new store shows (the editor preview shows more).
    store: { ...base.store, name: showcase.storeName, social_links: showcase.socialLinks ?? {}, isShowcase: true },
    products,
    categories,
    ...(showcase.posts ? { posts: showcase.posts } : {}),
    ...(showcase.demoPages ? { demoPages: showcase.demoPages } : {}),
    ...(showcase.headerPages ? { headerPages: showcase.headerPages as ThemeFixtureData["headerPages"] } : {}),
    ...(showcase.footerPages ? { footerPages: showcase.footerPages as ThemeFixtureData["footerPages"] } : {}),
  };
}
