/**
 * Seeds full editable, non-buyable demo content (`is_demo = true`) for new stores,
 * websites, and stalls, and when switching themes on a store that has no owner products.
 *
 * Guarantees:
 * - La Famous Boutique (`la-famous-boutique`) is strictly off limits and never touched.
 * - Existing stores with any owner product (`is_demo = false`) never get demo products
 *   added and never have owner content overwritten or deleted.
 * - Retry-safe / idempotent via unique `(store_id, demo_seed_key)` / `(store_id, slug)` indexes.
 * - Never writes invented social links or contact details onto `stores`.
 * - Never seeds fake sale prices (`compare_at_price` is always `null`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode, resolveThemeCode } from "./registry";
import { buildDefaultThemeConfig } from "./resolveThemeConfig";
import { validateThemeConfig } from "./validateThemeConfig";
import type { ThemeDefinition } from "./types";
import { withoutDemoBrand } from "./demoBrand";
import type { ThemeShowcase, ShowcaseProduct, ShowcaseCategory } from "./showcase";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { demoImagesFrom } from "@/lib/products/demoImages";
import { samplePinnedFacts } from "@/lib/stalls/item";
import { SAMPLE_SUBCATEGORIES_BY_THEME } from "@/lib/stalls/categories";
import { isSampleSaleLink } from "@/lib/menus/saleLinks";
import { BK_SALE_PATH } from "@/themes/beauty-klub/homeAnchors";
import { createStoreMenu, replaceStoreMenuAtomic, type NormalizedMenuItemInput } from "@/lib/menus/menuService";

const EXEMPT_THEMES = new Set(["la-famous-boutique"]);
const LEGAL_PAGE_SLUGS = new Set(["privacy", "privacy-policy", "terms", "terms-of-service", "refund", "refund-policy"]);

/** Themes that render their own built-in section navigation instead of store_menus when headerPages is empty. */
const BUILTIN_HEADER_NAV_THEMES = new Set(["beauty-klub", "zurea"]);

/** Neutral, promise-free footer info pages where a theme's demo footer links to them. */
const FOOTER_INFO_PAGES: Record<string, Array<{ slug: string; title: string; contentJson: Record<string, unknown>[] }>> = {
  glowing: [
    {
      slug: "shipping",
      title: "Delivery & returns",
      contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
    },
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Contact" }],
    },
  ],
  zurea: [
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Contact" }],
    },
    {
      slug: "delivery-returns",
      title: "Delivery & Returns",
      contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
    },
    {
      slug: "sizing",
      title: "Sizing",
      contentJson: [{ type: "paragraph", text: "When a product comes in different sizes, you can choose yours on its page. If you are not sure which size to pick, please get in touch before you order." }],
    },
  ],
  overprint: [
    {
      slug: "shipping",
      title: "Shipping & returns",
      contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
    },
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Contact" }],
    },
  ],
  repvale: [
    {
      slug: "delivery-returns",
      title: "Delivery & returns",
      contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
    },
    {
      slug: "size-guide",
      title: "Size guide",
      contentJson: [{ type: "paragraph", text: "When a product comes in different sizes, you can choose yours on its page. If you are not sure which size to pick, please get in touch before you order." }],
    },
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Get in touch" }],
    },
  ],
  "fresh-and-fit": [
    {
      slug: "faq",
      title: "FAQ & Contact",
      contentJson: [
        { type: "paragraph", text: "Answers to common questions about sizing, orders and support." },
        { type: "contact_form", form_heading: "Contact" },
      ],
    },
  ],
  motion: [
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Contact" }],
    },
  ],
  northform: [
    {
      slug: "contact",
      title: "Contact",
      contentJson: [{ type: "contact_form", form_heading: "Contact" }],
    },
  ],
  "she-like": [
    {
      slug: "shipping-and-returns",
      title: "Delivery & returns",
      contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
    },
  ],
};

/** These demo footers link to a delivery page from a column. */
const DELIVERY_PAGE = {
  slug: "delivery-returns",
  title: "Delivery & returns",
  contentJson: [{ type: "paragraph", text: "Delivery options and prices are shown at checkout. If you have a question about delivery or returns, please get in touch before you order." }],
};
for (const code of ["morrowfen", "sableacre", "velune"]) FOOTER_INFO_PAGES[code] = [DELIVERY_PAGE];

/** The demo footer lists these pages in this order (themes without a header menu of their own). */
const FOOTER_PAGE_ORDER = ["about", "faq", "contact", "shipping", "delivery-returns"];

/** Recursively replaces `showcase-cat-N` and `showcase-prod-N` placeholders with real seeded UUIDs. */
export function remapShowcaseIds(
  value: unknown,
  catIdByIndex: readonly string[],
  prodIdByIndex: readonly string[]
): unknown {
  if (typeof value === "string") {
    const catMatch = /^showcase-cat-(\d+)$/.exec(value);
    if (catMatch) {
      const idx = Number(catMatch[1]) - 1;
      return catIdByIndex[idx] ?? value;
    }
    const prodMatch = /^showcase-prod-(\d+)$/.exec(value);
    if (prodMatch) {
      const idx = Number(prodMatch[1]) - 1;
      return prodIdByIndex[idx] ?? value;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => remapShowcaseIds(item, catIdByIndex, prodIdByIndex));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = remapShowcaseIds(v, catIdByIndex, prodIdByIndex);
    }
    return out;
  }
  return value;
}

/** The same text for the same value, whatever order the database gives its keys back in. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v
  );
}

/**
 * True when a saved section value is missing or still the theme's own default, so the demo's value may
 * replace it. Defaults are compared raw, as a live stall gets them, and as the editor saves them.
 */
function untouchedSectionCheck(themeDef: ThemeDefinition) {
  const raw = [false, true].map((live) => buildDefaultThemeConfig(themeDef, { live }).sections);
  const defaults: Array<Record<string, Record<string, unknown>>> = [
    ...raw,
    ...raw.map((sections) => validateThemeConfig(themeDef, { tokens: {}, sections }).sanitized.sections),
  ];
  return (sectionId: string, key: string, saved: unknown): boolean => {
    if (saved === undefined || saved === null) return true;
    const text = stableJson(saved);
    return defaults.some((d) => d[sectionId]?.[key] !== undefined && stableJson(d[sectionId][key]) === text);
  };
}

export interface DemoContentPayload {
  themeCode: string;
  categories: ShowcaseCategory[];
  /** A stall demo's example sub-categories, under one of `categories`. */
  subcategories?: { parent: string; names: string[] };
  products: ShowcaseProduct[];
  pinnedProduct: ShowcaseProduct | null;
  posts: Array<{
    slug: string;
    title: string;
    summary?: string;
    bodyHtml?: string;
    coverUrl?: string;
    coverAlt?: string;
    tags?: string[];
    publishedAt?: string;
    authorName?: string;
    category?: { name: string; slug: string } | null;
  }>;
  pages: Array<{
    slug: string;
    title: string;
    contentJson: Record<string, unknown>[];
  }>;
  headerPages: NavPage[];
  isStall: boolean;
  isWebsite: boolean;
  sectionOverrides: Record<string, Record<string, unknown>>;
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64)
      .replace(/-+$/, "") || "item"
  );
}

function titleFromSlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Loads the canonical demo content for any theme (except off-limits la-famous-boutique):
 * 1. `themes/<code>/showcase.ts` when present (including northform).
 * 2. Stall `definition.ts` (`catalog.items`, `catalog.categories`, and `pinned_item`) for stall themes.
 */
export async function loadThemeDemoPayload(rawThemeCode: string): Promise<DemoContentPayload | null> {
  const code = resolveThemeCode(String(rawThemeCode || "").trim().toLowerCase());
  if (!code || EXEMPT_THEMES.has(code)) return null;

  const themeDef = getThemeByCode(code);
  if (!themeDef) return null;

  // 1. Try themes/<code>/showcase.ts
  let showcase: ThemeShowcase | null = null;
  try {
    const mod = (await import(`@/themes/${code}/showcase`)) as { showcase?: ThemeShowcase };
    if (mod?.showcase) showcase = mod.showcase;
  } catch {
    showcase = null;
  }

  if (showcase) {
    const posts = (showcase.posts ?? []).map((p) => ({
      slug: p.slug || slugify(p.title),
      title: p.title,
      summary: p.summary ?? "",
      bodyHtml: (p as any).bodyHtml ? String((p as any).bodyHtml) : `<p>${p.summary || p.title}</p>`,
      coverUrl: p.coverUrl ?? undefined,
      coverAlt: p.coverAlt ?? p.title,
      tags: Array.isArray((p as any).tags) ? ((p as any).tags as string[]) : [],
      publishedAt: p.publishedAt ?? undefined,
      // The demo's own brand name is never shown as an author on somebody else's store.
      authorName: p.authorName && p.authorName !== showcase.storeName ? p.authorName : "",
      category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
    }));
    // Never seed legal pages (privacy/terms/refund); owners write their own legal text
    const pages = Object.entries(showcase.demoPages ?? {})
      .map(([slug, blocks]) => ({
        slug: slugify(slug),
        title: titleFromSlug(slug),
        contentJson: Array.isArray(blocks) ? blocks : [],
      }))
      .filter((p) => !LEGAL_PAGE_SLUGS.has(p.slug));

    // Add theme-specific neutral footer info pages (delivery/returns, size guide, contact) where demo links to them
    const seenSlugs = new Set(pages.map((p) => p.slug));
    for (const extraPage of FOOTER_INFO_PAGES[code] ?? []) {
      if (!seenSlugs.has(extraPage.slug)) {
        seenSlugs.add(extraPage.slug);
        pages.push(extraPage);
      }
    }

    // For Beauty Klub, seed its starterPages (Delivery, Return Policy, Gift Card, Loyalty Program, About Us, Reviews, Contacts, Stores)
    // as neutral published demo pages so footer columns and Stores/Gift Cards tabs match the demo
    if (code === "beauty-klub" && Array.isArray(themeDef.starterPages)) {
      for (const title of themeDef.starterPages) {
        const slug = slugify(title);
        if (!seenSlugs.has(slug) && !LEGAL_PAGE_SLUGS.has(slug)) {
          seenSlugs.add(slug);
          pages.push({
            slug,
            title,
            contentJson: [
              {
                type: "paragraph",
                text: `Edit the ${title} page in your dashboard to share your store's own details.`,
              },
            ],
          });
        }
      }
    }

    // Merge explicit showcase.categories with any implicit per-product `extra.categories.name` (e.g. Repvale, Peg & Gable)
    const categories: ShowcaseCategory[] = [...(showcase.categories ?? [])];
    const catSlugSet = new Set(categories.map((c) => slugify(c.name)));
    for (const prod of showcase.products ?? []) {
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      const implicitCat = extra.categories as { name?: unknown } | undefined;
      const implicitName = typeof implicitCat?.name === "string" ? implicitCat.name.trim() : "";
      if (implicitName && !catSlugSet.has(slugify(implicitName))) {
        catSlugSet.add(slugify(implicitName));
        categories.push({ name: implicitName, image: "" });
      }
    }

    return {
      themeCode: code,
      categories,
      products: showcase.products ?? [],
      pinnedProduct: null,
      posts,
      pages,
      headerPages: showcase.headerPages ?? [],
      isStall: false,
      isWebsite: Boolean(themeDef.websiteOnly),
      sectionOverrides: withoutDemoBrand(showcase.sections, showcase.storeName),
    };
  }

  // 2. Stall themes without showcase.ts: read real preset `sample` (categories, postage, pinned item, gallery, facts)
  const stallSample = themeDef.stallSample as Record<string, any> | undefined;
  const catalogSec = themeDef.editableSections.find((s) => s.id === "catalog" || s.type === "stall_catalog");
  if (stallSample || catalogSec) {
    const rawCats =
      (Array.isArray(stallSample?.categories) ? stallSample.categories : null) ??
      catalogSec?.fields.find((f) => f.key === "categories")?.defaultValue;
    const rawItems =
      (Array.isArray(stallSample?.items) ? stallSample.items : null) ??
      catalogSec?.fields.find((f) => f.key === "items")?.defaultValue;

    const samplePostage =
      typeof stallSample?.pinnedPostage === "number" && Number.isFinite(stallSample.pinnedPostage)
        ? stallSample.pinnedPostage
        : 3.49;
    const samplePostageService =
      typeof stallSample?.pinnedPostageService === "string" && stallSample.pinnedPostageService.trim()
        ? stallSample.pinnedPostageService.trim()
        : "Royal Mail Tracked 48";
    const sampleOneOfOne = stallSample?.pinnedOneOfOne !== false;
    const sampleDigital = stallSample?.pinnedDigital === true;
    const sampleOffers = stallSample?.acceptOffers !== false;

    const catNames: string[] = Array.isArray(rawCats)
      ? (rawCats as unknown[])
          .map((c) => (typeof c === "string" ? c.trim() : String((c as any)?.name ?? "").trim()))
          .filter(Boolean)
      : [];
    const pinnedCategory = typeof stallSample?.pinnedCategory === "string" ? stallSample.pinnedCategory.split("/").pop()!.trim() : "";
    if (pinnedCategory && !catNames.some((c) => c.toLowerCase() === pinnedCategory.toLowerCase())) {
      catNames.push(pinnedCategory);
    }
    const categories: ShowcaseCategory[] = catNames.map((name) => ({ name, image: "" }));
    const sampleSubs = SAMPLE_SUBCATEGORIES_BY_THEME[code];
    let subsUsed = 0;
    // The demo deals the main category's items out over its sub-categories, in order.
    const nextSub = (category: string) =>
      sampleSubs && category.toLowerCase() === sampleSubs.main.toLowerCase()
        ? sampleSubs.subs[subsUsed++ % sampleSubs.subs.length]
        : undefined;

    const products: ShowcaseProduct[] = Array.isArray(rawItems)
      ? (rawItems as Array<Record<string, unknown>>).map((it) => {
          const img = String(it.image ?? "").trim();
          const altImg = String(it.altImage ?? "").trim();
          const title = String(it.title ?? it.name ?? "Sample item");
          const itemCat = String(it.category ?? "").trim();
          return {
            name: title,
            price: Number(it.price ?? 0) || 0,
            image: img,
            gallery: altImg ? [altImg] : [],
            description: String(it.description ?? "").trim() || `${title}${itemCat ? ` · ${itemCat}` : ""}`,
            extra: {
              categoryName: itemCat,
              subcategoryName: nextSub(itemCat),
              size_label: it.size ? String(it.size) : null,
              condition: it.condition ? String(it.condition) : null,
              postage_price: sampleDigital ? 0 : typeof it.postage === "number" && it.postage > 0 ? it.postage : samplePostage,
              postage_service: sampleDigital ? null : samplePostageService,
              stock: it.sold ? 0 : sampleOneOfOne ? 1 : 8,
              one_of_one: sampleOneOfOne,
              item_type: sampleDigital ? "digital" : "physical",
              accept_offers: sampleOffers,
            },
          };
        })
      : [];

    // Seed the demo's actual pinned item from preset `sample` with full gallery, size/colour/facts, postage and stock
    let pinnedProduct: ShowcaseProduct | null = null;
    const pinnedSec = themeDef.editableSections.find((s) => s.id === "pinned_item" || s.type === "stall_pinned_item");
    if (stallSample?.pinnedTitle && (!pinnedSec || pinnedSec.defaultEnabled !== false)) {
      const pinTitle = String(stallSample.pinnedTitle ?? "").trim();
      const pinGallery = Array.isArray(stallSample.pinnedGallery)
        ? (stallSample.pinnedGallery as unknown[]).map((g) => String(g ?? "").trim()).filter(Boolean)
        : [];
      // The demo's item page photos, in its order. The home card shows `pinnedImage` while the item is untouched.
      const pinImg = pinGallery[0] || String(stallSample.pinnedImage ?? "").trim();
      const pinPrice = Number(stallSample.pinnedPrice ?? stallSample.itemPage?.price ?? 0) || 18;
      const pinDesc = String(stallSample.pinnedDescription ?? "").trim() || pinTitle;
      const pinSize = String(stallSample.pinnedSize ?? "").trim() || null;
      const pinCondition = String(stallSample.pinnedCondition ?? "").trim() || null;
      const pinFacts = samplePinnedFacts(stallSample);
      const pinSizes = Array.isArray(stallSample.itemPage?.sizes) ? stallSample.itemPage.sizes : [];
      const pinColors = Array.isArray(stallSample.itemPage?.colours) ? stallSample.itemPage.colours : [];

      if (pinTitle) {
        // If the pinned item also appears in sample.items, drop the duplicate catalog entry so it is seeded once with full pinned data
        const dupIdx = products.findIndex((p) => p.name.toLowerCase() === pinTitle.toLowerCase());
        const pinSub = products[dupIdx]?.extra?.subcategoryName;
        if (dupIdx !== -1) products.splice(dupIdx, 1);
        pinnedProduct = {
          name: pinTitle,
          price: pinPrice,
          image: pinImg,
          gallery: pinGallery.slice(1),
          description: pinDesc,
          extra: {
            categoryName: pinnedCategory,
            subcategoryName: pinSub,
            size_label: pinSize,
            condition: pinCondition,
            postage_price: sampleDigital ? 0 : samplePostage,
            postage_service: sampleDigital ? null : samplePostageService,
            item_facts: pinFacts,
            sizes: pinSizes,
            colors: pinColors,
            stock: sampleOneOfOne ? 1 : 12,
            one_of_one: sampleOneOfOne,
            item_type: sampleDigital ? "digital" : "physical",
            accept_offers: sampleOffers,
            pinned: true,
          },
        };
      }
    }

    return {
      themeCode: code,
      categories,
      ...(sampleSubs ? { subcategories: { parent: sampleSubs.main, names: sampleSubs.subs } } : {}),
      products,
      pinnedProduct,
      posts: [],
      pages: [],
      headerPages: [],
      isStall: true,
      isWebsite: false,
      sectionOverrides: {},
    };
  }

  return {
    themeCode: code,
    categories: [],
    products: [],
    pinnedProduct: null,
    posts: [],
    pages: [],
    headerPages: [],
    isStall: false,
    isWebsite: Boolean(themeDef.websiteOnly),
    sectionOverrides: {},
  };
}

export interface SeedDemoResult {
  seeded: boolean;
  reason?: "exempt" | "no_payload" | "has_owner_products" | "error";
  errors?: string[];
  categoriesSeeded: number;
  productsSeeded: number;
  variantsSeeded: number;
  pagesSeeded: number;
  postsSeeded: number;
}

/**
 * Seeds normalized `product_option_groups`, `product_option_values`, `product_variants`,
 * and `product_variant_options` for a demo product whose showcase `extra` includes them.
 * Retry-safe: skips if the product already has option groups.
 */
async function seedProductOptionsAndVariants(
  admin: SupabaseClient,
  productId: string,
  extra: Record<string, unknown>
): Promise<number> {
  const rawGroups = Array.isArray(extra.product_option_groups)
    ? (extra.product_option_groups as Array<Record<string, unknown>>)
    : [];
  const rawVariants = Array.isArray(extra.product_variants)
    ? (extra.product_variants as Array<Record<string, unknown>>)
    : [];
  if (rawGroups.length === 0 || rawVariants.length === 0) return 0;

  // Idempotency: if option groups already exist for this product, skip
  const { count: existingGroups } = await admin
    .from("product_option_groups")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId);
  if ((existingGroups ?? 0) > 0) return 0;

  // Map showcase fake option_value_id -> real inserted option_value UUID
  const valueIdMap = new Map<string, string>();
  for (let gIdx = 0; gIdx < rawGroups.length; gIdx++) {
    const g = rawGroups[gIdx];
    const groupName = String(g.name ?? "").trim();
    if (!groupName) continue;
    const { data: insertedGroup, error: gErr } = await admin
      .from("product_option_groups")
      .insert({
        product_id: productId,
        name: groupName,
        position: typeof g.position === "number" ? g.position : gIdx,
      })
      .select("id")
      .single();
    if (gErr || !insertedGroup) continue;

    const rawVals = Array.isArray(g.product_option_values)
      ? (g.product_option_values as Array<Record<string, unknown>>)
      : [];
    for (let vIdx = 0; vIdx < rawVals.length; vIdx++) {
      const v = rawVals[vIdx];
      const valText = String(v.value ?? "").trim();
      if (!valText) continue;
      const { data: insertedVal } = await admin
        .from("product_option_values")
        .insert({
          option_group_id: insertedGroup.id,
          value: valText,
          position: typeof v.position === "number" ? v.position : vIdx,
        })
        .select("id")
        .single();
      if (insertedVal?.id && v.id) {
        valueIdMap.set(String(v.id), insertedVal.id);
      }
    }
  }

  let variantsCreated = 0;
  for (let vIdx = 0; vIdx < rawVariants.length; vIdx++) {
    const v = rawVariants[vIdx];
    const { data: insertedVar, error: vErr } = await admin
      .from("product_variants")
      .insert({
        product_id: productId,
        sku: v.sku ? String(v.sku) : null,
        price: typeof v.price === "number" ? v.price : null,
        // Never seed fake sale prices on demo variants
        compare_at_price: null,
        // The option's own photo, so the product page opens on the same picture as the demo.
        image_url: typeof v.image_url === "string" && v.image_url ? v.image_url : null,
        stock: typeof v.stock === "number" ? v.stock : 8,
        active: v.active !== false,
        is_default: v.is_default === true,
        position: vIdx,
      })
      .select("id")
      .single();
    if (vErr || !insertedVar) continue;
    variantsCreated += 1;

    const pvos = Array.isArray(v.product_variant_options)
      ? (v.product_variant_options as Array<Record<string, unknown>>)
      : [];
    const linkRows: Array<{ variant_id: string; option_value_id: string }> = [];
    for (const pvo of pvos) {
      const origId = String(pvo.option_value_id ?? (pvo.product_option_values as any)?.id ?? "");
      const realValId = valueIdMap.get(origId);
      if (realValId) {
        linkRows.push({ variant_id: insertedVar.id, option_value_id: realValId });
      }
    }
    if (linkRows.length > 0) {
      await admin.from("product_variant_options").insert(linkRows);
    }
  }
  return variantsCreated;
}

/** Creates the demo's blog categories (existing ones with the same address are kept) and returns slug -> id. */
async function seedBlogCategories(
  admin: SupabaseClient,
  storeId: string,
  posts: DemoContentPayload["posts"]
): Promise<Map<string, string>> {
  const bySlug = new Map<string, string>();
  for (const post of posts) if (post.category) bySlug.set(post.category.slug, post.category.name);
  if (bySlug.size === 0) return new Map();
  const { error } = await admin.from("blog_categories").upsert(
    [...bySlug].map(([slug, name], position) => ({ store_id: storeId, name, slug, position })),
    { onConflict: "store_id,slug", ignoreDuplicates: true }
  );
  if (error) console.error("[seedDemoContent] blog_categories upsert failed:", error.message);
  const { data } = await admin.from("blog_categories").select("id, slug").eq("store_id", storeId);
  return new Map(((data ?? []) as Array<{ id: string; slug: string }>).map((c) => [c.slug, c.id]));
}

/**
 * Removes the blog categories that came with the last theme's sample posts. A category with another
 * name, or with any post left in it, is the owner's and stays.
 */
async function removeOldDemoBlogCategories(
  admin: SupabaseClient,
  storeId: string,
  oldPosts: Array<{ demo_seed_key: string | null }>
): Promise<void> {
  const codes = new Set(oldPosts.map((p) => String(p.demo_seed_key ?? "").split(":post:")[0]).filter(Boolean));
  for (const oldCode of codes) {
    const old = await loadThemeDemoPayload(oldCode);
    const names = new Map((old?.posts ?? []).flatMap((p) => (p.category ? [[p.category.slug, p.category.name] as const] : [])));
    if (names.size === 0) continue;
    const { data } = await admin.from("blog_categories").select("id, name, slug").eq("store_id", storeId);
    for (const cat of (data ?? []) as Array<{ id: string; name: string; slug: string }>) {
      if (names.get(cat.slug) !== cat.name) continue;
      const { count, error } = await admin
        .from("blog_posts")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId)
        .eq("category_id", cat.id);
      if (error || (count ?? 0) > 0) continue;
      await admin.from("blog_categories").delete().eq("id", cat.id).eq("store_id", storeId);
    }
  }
}

/**
 * Seeds a theme's full demo content into a store as real, editable `is_demo = true` records.
 * - Safe to retry: unique `(store_id, demo_seed_key)` / `(store_id, slug)` prevents duplicates.
 * - Never touches owner items (`is_demo = false`).
 * - Never runs for `la-famous-boutique`.
 */
export async function seedThemeDemoContent(
  admin: SupabaseClient,
  storeId: string,
  rawThemeCode: string,
  options: { mode: "create" | "switch" } = { mode: "create" }
): Promise<SeedDemoResult> {
  const empty: SeedDemoResult = {
    seeded: false,
    categoriesSeeded: 0,
    productsSeeded: 0,
    variantsSeeded: 0,
    pagesSeeded: 0,
    postsSeeded: 0,
  };

  const code = resolveThemeCode(String(rawThemeCode || "").trim().toLowerCase());
  if (!code || EXEMPT_THEMES.has(code)) {
    return { ...empty, reason: "exempt" };
  }

  const payload = await loadThemeDemoPayload(code);
  if (!payload) {
    return { ...empty, reason: "no_payload" };
  }

  // Check if the store already has any owner products (`is_demo = false`).
  const { count: ownerProductCount, error: ownerCountErr } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("is_demo", false);

  if (ownerCountErr) {
    console.error("[seedDemoContent] owner product check failed:", ownerCountErr.message);
    return { ...empty, reason: "error", errors: [ownerCountErr.message] };
  }

  if ((ownerProductCount ?? 0) > 0) {
    return { ...empty, reason: "has_owner_products" };
  }

  const errors: string[] = [];

  // On theme switch (with zero owner products), replace ONLY untouched demo records (`is_demo = true`)
  // and replace ONLY an untouched seeded demo header menu (`is_demo = true`) so owner-edited menus are never lost.
  if (options.mode === "switch") {
    const { data: oldPosts } = await admin
      .from("blog_posts")
      .select("demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);
    // Delete products before categories so Postgres FK/cascade locks on product_categories and
    // products.category_id never deadlock under concurrent deletes.
    const dProd = await admin.from("products").delete().eq("store_id", storeId).eq("is_demo", true);
    const [dCat, dPost, dPage, dMenu] = await Promise.all([
      admin.from("categories").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("blog_posts").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("store_pages").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("store_menus").delete().eq("store_id", storeId).eq("location", "header").eq("is_demo", true),
    ]);
    for (const [label, res] of [
      ["products delete", dProd],
      ["categories delete", dCat],
      ["blog_posts delete", dPost],
      ["store_pages delete", dPage],
      ["store_menus delete", dMenu],
    ] as const) {
      if (res?.error) {
        console.error(`[seedDemoContent] ${label} failed:`, res.error.message);
        errors.push(`${label}: ${res.error.message}`);
      }
    }
    await removeOldDemoBlogCategories(admin, storeId, (oldPosts ?? []) as Array<{ demo_seed_key: string | null }>);
  }

  // 1. Seed categories (deduped by slug; canonical first occurrence wins so no serum-2 / serum-3 clutter)
  const catIdBySlug = new Map<string, string>();
  const catIdByIndex: string[] = [];
  if (payload.categories.length > 0) {
    const seenCatSlugs = new Set<string>();
    const uniqueCats: Array<{ origIdx: number; name: string; slug: string; image: string }> = [];
    payload.categories.forEach((cat, idx) => {
      const slug = slugify(cat.name);
      if (seenCatSlugs.has(slug)) return;
      seenCatSlugs.add(slug);
      uniqueCats.push({ origIdx: idx, name: cat.name, slug, image: cat.image || "" });
    });

    const catRows = uniqueCats.map((cat, idx) => ({
      store_id: storeId,
      name: cat.name,
      slug: cat.slug,
      image_url: cat.image || null,
      active: true,
      sort_order: idx,
      is_demo: true,
      demo_seed_key: `${code}:cat:${idx}:${cat.slug}`,
    }));
    const { error: catErr } = await admin
      .from("categories")
      .upsert(catRows, { onConflict: "store_id,slug", ignoreDuplicates: true });
    if (catErr) {
      console.error("[seedDemoContent] categories upsert failed:", catErr.message);
      errors.push(`categories: ${catErr.message}`);
    }

    const { data: savedCats } = await admin
      .from("categories")
      .select("id, slug, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    for (const c of savedCats ?? []) {
      if (c.slug) catIdBySlug.set(c.slug, c.id);
    }
    payload.categories.forEach((cat, idx) => {
      const id = catIdBySlug.get(slugify(cat.name));
      if (id) catIdByIndex[idx] = id;
    });

    const parentId = payload.subcategories ? catIdBySlug.get(slugify(payload.subcategories.parent)) : undefined;
    if (payload.subcategories && parentId) {
      const { data: savedSubs, error: subErr } = await admin
        .from("categories")
        .upsert(
          payload.subcategories.names.map((name, idx) => ({
            store_id: storeId,
            name,
            slug: slugify(name),
            parent_id: parentId,
            active: true,
            sort_order: idx,
            is_demo: true,
            demo_seed_key: `${code}:subcat:${idx}:${slugify(name)}`,
          })),
          { onConflict: "store_id,slug", ignoreDuplicates: true }
        )
        .select("id, slug");
      if (subErr) {
        console.error("[seedDemoContent] sub-categories upsert failed:", subErr.message);
        errors.push(`sub-categories: ${subErr.message}`);
      }
      for (const c of savedSubs ?? []) catIdBySlug.set(c.slug, c.id);
    }
  }

  // 2. Seed products in exact demo order (staggered created_at descending so ORDER BY created_at DESC matches idx 0..N)
  let productsSeeded = 0;
  let variantsSeeded = 0;
  const prodIdByIndex: string[] = [];
  const allProducts: Array<{ prod: ShowcaseProduct; key: string; idx: number; isPinned: boolean }> = [
    ...payload.products.map((prod, idx) => ({
      prod,
      key: `${code}:prod:${idx}:${slugify(prod.name)}`,
      idx,
      isPinned: false,
    })),
    ...(payload.pinnedProduct
      ? [
          {
            prod: payload.pinnedProduct,
            key: `${code}:pinned:0:${slugify(payload.pinnedProduct.name)}`,
            idx: payload.products.length,
            isPinned: true,
          },
        ]
      : []),
  ];

  if (allProducts.length > 0) {
    const baseMs = Date.now();
    const prodRows = allProducts.map(({ prod, key, idx, isPinned }) => {
      const slug = slugify(prod.name);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      const imageUrls = [prod.image, ...(prod.gallery ?? [])].filter(Boolean);
      let categoryId: string | null = null;
      let categoryName: string | null = null;

      // Resolve category in priority order:
      // 1. extra.category_id ("showcase-cat-N" or Overprint "op-cat-<slug>")
      // 2. extra.categories?.name (e.g. Repvale, Peg & Gable)
      // 3. extra.categoryName (stalls & explicit showcase names)
      // 4. round-robin fallback only when no category hint is given
      if (typeof extra.category_id === "string" && extra.category_id.trim()) {
        const rawCatId = extra.category_id.trim();
        const scMatch = /^showcase-cat-(\d+)$/.exec(rawCatId);
        if (scMatch) {
          const catIdx = Number(scMatch[1]) - 1;
          categoryId = catIdByIndex[catIdx] ?? null;
          categoryName = payload.categories[catIdx]?.name ?? null;
        } else if (rawCatId.startsWith("op-cat-")) {
          const opSlug = slugify(rawCatId.slice("op-cat-".length));
          categoryId = catIdBySlug.get(opSlug) ?? null;
          categoryName = payload.categories.find((c) => slugify(c.name) === opSlug)?.name ?? null;
        } else {
          const bySlug = catIdBySlug.get(slugify(rawCatId));
          if (bySlug) categoryId = bySlug;
        }
      }
      if (!categoryId && extra.categories && typeof extra.categories === "object") {
        const impName = String((extra.categories as any).name ?? "").trim();
        if (impName) {
          categoryName = impName;
          categoryId = catIdBySlug.get(slugify(impName)) ?? null;
        }
      }
      if (!categoryId && typeof extra.categoryName === "string" && extra.categoryName.trim()) {
        categoryName = extra.categoryName.trim();
        categoryId = catIdBySlug.get(slugify(categoryName)) ?? null;
      }
      // The item keeps showing its main category's name, like the demo, and is filed one level down.
      if (typeof extra.subcategoryName === "string") {
        categoryId = catIdBySlug.get(slugify(extra.subcategoryName)) ?? categoryId;
      }
      if (!categoryId && catIdByIndex.length > 0 && !payload.isStall) {
        const fallbackIdx = idx % catIdByIndex.length;
        categoryId = catIdByIndex[fallbackIdx] ?? null;
        categoryName = payload.categories[fallbackIdx]?.name ?? null;
      }

      return {
        store_id: storeId,
        name: prod.name,
        handle: `${slug}-${idx + 1}`,
        description: prod.description ?? "",
        price: prod.price,
        // Never seed fake sale prices on demo items (Founder rule: sale badges only on real discounts)
        compare_at_price: null,
        stock: typeof extra.stock === "number" ? extra.stock : 10,
        image_url: imageUrls[0] ?? null,
        image_urls: imageUrls,
        category_id: categoryId,
        category: categoryName,
        active: true,
        status: "active",
        visibility: "visible",
        new_arrival: Boolean(extra.new_arrival),
        sizes: Array.isArray(extra.sizes) ? extra.sizes : [],
        colors: Array.isArray(extra.colors) ? extra.colors : [],
        variants: extra.variants ?? [],
        custom_content: { ...((extra.custom_content as Record<string, unknown>) ?? {}), ...demoImagesFrom(extra) },
        size_label: typeof extra.size_label === "string" ? extra.size_label : null,
        condition: typeof extra.condition === "string" ? extra.condition : null,
        postage_price: typeof extra.postage_price === "number" ? extra.postage_price : 0,
        postage_service: typeof extra.postage_service === "string" ? extra.postage_service : null,
        item_facts: Array.isArray(extra.item_facts) ? extra.item_facts : [],
        item_type: typeof extra.item_type === "string" ? extra.item_type : "physical",
        one_of_one: typeof extra.one_of_one === "boolean" ? extra.one_of_one : false,
        accept_offers: typeof extra.accept_offers === "boolean" ? extra.accept_offers : false,
        pinned: isPinned || extra.pinned === true,
        created_at: new Date(baseMs - idx * 1000).toISOString(),
        is_demo: true,
        demo_seed_key: key,
      };
    });

    const { error: prodErr } = await admin
      .from("products")
      .upsert(prodRows, { onConflict: "store_id,demo_seed_key", ignoreDuplicates: true });
    if (prodErr) {
      console.error("[seedDemoContent] products upsert failed:", prodErr.message);
      errors.push(`products: ${prodErr.message}`);
    }

    const { data: savedProds } = await admin
      .from("products")
      .select("id, category_id, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    productsSeeded = (savedProds ?? []).length;

    const prodIdByKey = new Map<string, string>();
    for (const p of savedProds ?? []) {
      if (p.demo_seed_key) prodIdByKey.set(p.demo_seed_key, p.id);
    }

    // Build 0-indexed prodIdByIndex matching payload.products[idx] so showcase-prod-N remaps cleanly
    allProducts.forEach(({ key, idx, isPinned }) => {
      if (!isPinned) {
        const id = prodIdByKey.get(key);
        if (id) prodIdByIndex[idx] = id;
      }
    });

    // Remap any `showcase-prod-N` / `showcase-cat-N` inside products.custom_content (e.g. related.ids)
    for (const { prod, key } of allProducts) {
      const prodId = prodIdByKey.get(key);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      if (prodId && extra.custom_content && typeof extra.custom_content === "object") {
        const rawJson = JSON.stringify(extra.custom_content);
        if (rawJson.includes("showcase-prod-") || rawJson.includes("showcase-cat-")) {
          const remapped = {
            ...(remapShowcaseIds(extra.custom_content, catIdByIndex, prodIdByIndex) as Record<string, unknown>),
            ...demoImagesFrom(extra),
          };
          await admin
            .from("products")
            .update({ custom_content: remapped })
            .eq("id", prodId)
            .eq("store_id", storeId);
        }
      }
    }

    // Link product_categories for any seeded product with a category_id
    const pcLinks = (savedProds ?? [])
      .filter((p) => p.category_id)
      .map((p) => ({ product_id: p.id, category_id: p.category_id }));
    if (pcLinks.length > 0) {
      await admin
        .from("product_categories")
        .upsert(pcLinks, { onConflict: "product_id,category_id", ignoreDuplicates: true });
    }

    // Seed normalized product_option_groups / product_option_values / product_variants / product_variant_options
    for (const { prod, key } of allProducts) {
      const prodId = prodIdByKey.get(key);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      if (prodId && Array.isArray(extra.product_option_groups) && Array.isArray(extra.product_variants)) {
        variantsSeeded += await seedProductOptionsAndVariants(admin, prodId, extra);
      }
    }
  }

  // 3. Seed demo pages. A page that already has this address stays as it is, on a new store too.
  let pagesSeeded = 0;
  const pagesToSeed = [...payload.pages];
  // For store themes with no custom showcase.headerPages (e.g. Motion, Core, Glowing) and no built-in section nav,
  // ensure published About & FAQ pages exist so the header matches the demo
  const needsDefaultStoreMenu =
    !payload.isStall &&
    !payload.isWebsite &&
    payload.headerPages.length === 0 &&
    !BUILTIN_HEADER_NAV_THEMES.has(code);
  if (needsDefaultStoreMenu) {
    const existingSlugs = new Set(pagesToSeed.map((p) => p.slug));
    if (!existingSlugs.has("about")) {
      pagesToSeed.push({
        slug: "about",
        title: "About",
        contentJson: [{ type: "paragraph", text: "Welcome to our store. Edit this page in your dashboard to share your story." }],
      });
    }
    if (!existingSlugs.has("faq")) {
      pagesToSeed.push({
        slug: "faq",
        title: "FAQ",
        contentJson: [{ type: "paragraph", text: "Answers to common questions about sizing, orders and support." }],
      });
    }
    if (!existingSlugs.has("contact")) {
      pagesToSeed.push({
        slug: "contact",
        title: "Contact",
        contentJson: [{ type: "contact_form", form_heading: "Contact" }],
      });
    }
  }

  if (pagesToSeed.length > 0) {
    const seenPageSlugs = new Set<string>();
    const pageRows = pagesToSeed
      .filter((p) => {
        if (seenPageSlugs.has(p.slug)) return false;
        seenPageSlugs.add(p.slug);
        return true;
      })
      .map((p) => ({
        store_id: storeId,
        title: p.title,
        slug: p.slug,
        content_json: p.contentJson,
        is_published: true,
        // The demo footer of these themes lists its pages, so the live footer needs them marked.
        show_in_footer: needsDefaultStoreMenu && FOOTER_PAGE_ORDER.includes(p.slug),
        footer_order: Math.max(0, FOOTER_PAGE_ORDER.indexOf(p.slug)),
        is_demo: true,
        demo_seed_key: `${code}:page:${p.slug}`,
      }));
    const { data: savedPages, error: pageErr } = await admin
      .from("store_pages")
      .upsert(pageRows, { onConflict: "store_id,slug", ignoreDuplicates: true })
      .select("id");
    if (pageErr) {
      console.error("[seedDemoContent] store_pages upsert failed:", pageErr.message);
      errors.push(`store_pages: ${pageErr.message}`);
    } else {
      pagesSeeded = (savedPages ?? []).length;
    }
  }

  // 4. Seed demo blog posts (idempotent)
  let postsSeeded = 0;
  if (payload.posts.length > 0) {
    const nowIso = new Date().toISOString();
    const categoryIds = await seedBlogCategories(admin, storeId, payload.posts);
    const seenPostSlugs = new Set<string>();
    const postRows = payload.posts
      .filter((p) => {
        if (seenPostSlugs.has(p.slug)) return false;
        seenPostSlugs.add(p.slug);
        return true;
      })
      .map((p) => ({
        store_id: storeId,
        title: p.title,
        slug: p.slug,
        summary: p.summary ?? "",
        body_html: p.bodyHtml ?? "",
        cover_url: p.coverUrl ?? "",
        cover_alt: p.coverAlt ?? p.title,
        tags: p.tags ?? [],
        status: "published",
        // The demo's own dates, but never a date in the future.
        published_at: p.publishedAt && Date.parse(p.publishedAt) < Date.parse(nowIso) ? p.publishedAt : nowIso,
        author_name: p.authorName ?? "",
        category_id: (p.category && categoryIds.get(p.category.slug)) || null,
        is_demo: true,
        demo_seed_key: `${code}:post:${p.slug}`,
      }));
    const { data: savedPosts, error: postErr } = await admin
      .from("blog_posts")
      .upsert(postRows, { onConflict: "store_id,slug", ignoreDuplicates: true })
      .select("id");
    if (postErr) {
      console.error("[seedDemoContent] blog_posts upsert failed:", postErr.message);
      errors.push(`blog_posts: ${postErr.message}`);
    } else {
      postsSeeded = (savedPosts ?? []).length;
    }
  }

  // 5. Merge showcase sectionOverrides into store_theme_configs.theme_settings.sections.
  // The editor saves the owner's words before a theme switch gets here, so on a switch only values
  // still at the theme's default take the demo's value.
  if (Object.keys(payload.sectionOverrides).length > 0) {
    const { data: cfgRow } = await admin
      .from("store_theme_configs")
      .select("theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();

    const ts = (cfgRow?.theme_settings ?? null) as Record<string, unknown> | null;
    if (ts && typeof ts === "object") {
      const existingSections = (ts.sections ?? {}) as Record<string, Record<string, unknown>>;
      const nextSections: Record<string, Record<string, unknown>> = { ...existingSections };
      const themeDef = options.mode === "switch" ? getThemeByCode(code) : null;
      const isUntouched = themeDef ? untouchedSectionCheck(themeDef) : () => true;
      for (const [secId, rawOverride] of Object.entries(payload.sectionOverrides)) {
        if (!rawOverride || typeof rawOverride !== "object") continue;
        const cleanOverride: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawOverride)) {
          if (secId === "header" && k === "logoImage") continue;
          if (!isUntouched(secId, k, existingSections[secId]?.[k])) continue;
          cleanOverride[k] = remapShowcaseIds(v, catIdByIndex, prodIdByIndex);
        }
        nextSections[secId] = { ...(nextSections[secId] ?? {}), ...cleanOverride };
      }
      await admin
        .from("store_theme_configs")
        .update({
          theme_settings: { ...ts, sections: nextSections },
          updated_at: new Date().toISOString(),
        })
        .eq("store_id", storeId);
    }
  }

  // 6. Seed header menu from showcase.headerPages (or default About/FAQ for store themes)
  const navPages: NavPage[] =
    payload.headerPages.length > 0
      ? payload.headerPages
      : needsDefaultStoreMenu
        ? [
            { title: "About", slug: "about", href: "/pages/about" },
            { title: "FAQ", slug: "faq", href: "/pages/faq" },
          ]
        : [];

  if (navPages.length > 0) {
    try {
      const { data: existingHeader } = await admin
        .from("store_menus")
        .select("id, is_demo")
        .eq("store_id", storeId)
        .eq("location", "header")
        .maybeSingle();

      // Never touch an owner-edited header menu (`is_demo === false`) on theme switch
      const isOwnerEditedOnSwitch =
        options.mode === "switch" && existingHeader && existingHeader.is_demo !== true;

      let menuId = existingHeader?.id as string | undefined;
      let hasItems = false;
      if (menuId) {
        const { count } = await admin
          .from("store_menu_items")
          .select("id", { count: "exact", head: true })
          .eq("menu_id", menuId);
        hasItems = (count ?? 0) > 0;
      } else if (!isOwnerEditedOnSwitch) {
        const created = await createStoreMenu(admin, {
          storeId,
          title: "Header menu",
          location: "header",
        });
        if (created.ok) menuId = created.menu.id;
      }

      if (menuId && !hasItems && !isOwnerEditedOnSwitch) {
        // A sample link to a sample product is left out when the store doesn't have that product.
        let handles: Set<string> | null = null;
        const wanted = navPages
          .flatMap((p) => [p, ...(p.children ?? [])])
          .filter((p) => p.href?.startsWith("/product/"))
          .map((p) => p.href!.slice("/product/".length));
        if (wanted.length > 0) {
          const { data, error } = await admin.from("products").select("handle").eq("store_id", storeId).in("handle", wanted);
          // A failed read must not drop the links for good: the menu stays empty and is filled next time.
          if (error) throw new Error(`product links: ${error.message}`);
          handles = new Set((data ?? []).map((row: { handle: string | null }) => `/product/${row.handle}`));
        }
        const leadsSomewhere = (p: NavPage) => !p.href?.startsWith("/product/") || Boolean(handles?.has(p.href));

        const toNavInput = (p: NavPage): NormalizedMenuItemInput => {
          const demoHref = p.href || (p.slug ? `/${p.slug.replace(/^\/+/, "")}` : "/");
          // A sample Sale link opens the sale page, which a live menu only shows while something is reduced.
          const rawHref = isSampleSaleLink(p.title, demoHref) ? BK_SALE_PATH : demoHref;
          return {
            label: p.title,
            link_type: "custom",
            target_id: null,
            target_url: rawHref,
            open_in_new_tab: Boolean(p.openInNewTab),
            ...(p.children && p.children.length > 0
              ? { children: p.children.filter(leadsSomewhere).map(toNavInput) }
              : {}),
          };
        };
        const replaced = await replaceStoreMenuAtomic(admin, {
          storeId,
          menuId,
          items: navPages.filter(leadsSomewhere).map(toNavInput),
        });
        if (replaced.ok) {
          await admin
            .from("store_menus")
            .update({ is_demo: true })
            .eq("id", menuId)
            .eq("store_id", storeId);
        }
      }
    } catch (err) {
      console.error("[seedDemoContent] header menu seed failed:", err);
      errors.push(`header_menu: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const anySeeded =
    catIdBySlug.size > 0 || productsSeeded > 0 || pagesSeeded > 0 || postsSeeded > 0;

  return {
    seeded: errors.length === 0 && (anySeeded || payload.products.length === 0),
    ...(errors.length > 0 ? { reason: "error" as const, errors } : {}),
    categoriesSeeded: catIdBySlug.size,
    productsSeeded,
    variantsSeeded,
    pagesSeeded,
    postsSeeded,
  };
}
