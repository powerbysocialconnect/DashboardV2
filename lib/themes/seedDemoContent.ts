/**
 * Seeds full editable, non-buyable demo content (`is_demo = true`) for new stores,
 * websites, and stalls, and when switching themes on a store that has no owner products.
 *
 * Guarantees:
 * - La Famous Boutique (`la-famous-boutique`) is strictly off limits and never touched.
 * - Existing stores with any owner product (`is_demo = false`) never get demo products
 *   added and never have owner content overwritten or deleted.
 * - Retry-safe / idempotent via partial unique `(store_id, demo_seed_key)` indexes.
 * - Never writes invented social links or contact details onto `stores`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getThemeByCode, resolveThemeCode } from "./registry";
import type { ThemeShowcase, ShowcaseProduct, ShowcaseCategory } from "./showcase";
import type { NavPage } from "@/components/themes/shared/NavSidebar";
import { createStoreMenu, replaceStoreMenuAtomic, type NormalizedMenuItemInput } from "@/lib/menus/menuService";

const EXEMPT_THEMES = new Set(["la-famous-boutique"]);

const NORTHFORM_FALLBACK_CATEGORIES: ShowcaseCategory[] = [
  { name: "Outerwear", image: "/themes/northform/legacy-campaign.webp" },
  { name: "Knitwear", image: "/themes/northform/lookbook-campaign.webp" },
  { name: "Accessories", image: "/themes/northform/creator-campaign.webp" },
];

const NORTHFORM_FALLBACK_PRODUCTS: ShowcaseProduct[] = [
  { name: "Field Overshirt", price: 110, image: "/themes/northform/legacy-campaign.webp", description: "Heavyweight cotton overshirt cut for everyday layering." },
  { name: "Ribbed Crew Knit", price: 95, image: "/themes/northform/lookbook-campaign.webp", description: "Midweight wool-blend knit with structured cuffs." },
  { name: "Studio Work Jacket", price: 145, image: "/themes/northform/creator-campaign.webp", description: "Relaxed utility jacket in brushed twill." },
  { name: "Tapered Twill Trouser", price: 88, image: "/themes/northform/legacy-campaign.webp", description: "Clean straight-taper silhouette for daily wear." },
];

export interface DemoContentPayload {
  themeCode: string;
  categories: ShowcaseCategory[];
  products: ShowcaseProduct[];
  posts: Array<{
    slug: string;
    title: string;
    summary?: string;
    bodyHtml?: string;
    coverUrl?: string;
    coverAlt?: string;
    tags?: string[];
  }>;
  pages: Array<{
    slug: string;
    title: string;
    contentJson: Record<string, unknown>[];
  }>;
  headerPages: NavPage[];
  isStall: boolean;
  sectionOverrides: Record<string, Record<string, unknown>>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "item";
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
 * 1. `themes/<code>/showcase.ts` when present (26 themes).
 * 2. Stall `definition.ts` (`catalog.items` & `catalog.categories`) for stall themes.
 * 3. Shared `buildThemeFixture` fallback for `northform` (no showcase.ts).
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
      bodyHtml: `<p>${p.summary || p.title}</p>`,
      coverUrl: p.coverUrl ?? undefined,
      coverAlt: p.coverAlt ?? p.title,
      tags: Array.isArray((p as any).tags) ? ((p as any).tags as string[]) : [],
    }));
    const pages = Object.entries(showcase.demoPages ?? {}).map(([slug, blocks]) => ({
      slug: slugify(slug),
      title: titleFromSlug(slug),
      contentJson: Array.isArray(blocks) ? blocks : [],
    }));
    return {
      themeCode: code,
      categories: showcase.categories ?? [],
      products: showcase.products ?? [],
      posts,
      pages,
      headerPages: showcase.headerPages ?? [],
      isStall: false,
      sectionOverrides: showcase.sections ?? {},
    };
  }

  // 2. Stall themes without showcase.ts: read catalog.items & catalog.categories from definition.ts
  const catalogSec = themeDef.editableSections.find((s) => s.id === "catalog" || s.type === "stall_catalog");
  if (catalogSec) {
    const rawCats = catalogSec.fields.find((f) => f.key === "categories")?.defaultValue;
    const rawItems = catalogSec.fields.find((f) => f.key === "items")?.defaultValue;
    const categories: ShowcaseCategory[] = Array.isArray(rawCats)
      ? (rawCats as unknown[])
          .map((c) => (typeof c === "string" ? c.trim() : String((c as any)?.name ?? "").trim()))
          .filter(Boolean)
          .map((name) => ({ name, image: "" }))
      : [];
    const products: ShowcaseProduct[] = Array.isArray(rawItems)
      ? (rawItems as Array<Record<string, unknown>>).map((it) => {
          const img = String(it.image ?? "").trim();
          const altImg = String(it.altImage ?? "").trim();
          return {
            name: String(it.title ?? it.name ?? "Sample item"),
            price: Number(it.price ?? 0) || 0,
            image: img,
            gallery: altImg ? [altImg] : [],
            description: String(it.description ?? ""),
            extra: {
              categoryName: String(it.category ?? "").trim(),
              size_label: it.size ? String(it.size) : null,
              condition: it.condition ? String(it.condition) : null,
              postage_price: typeof it.postage === "number" ? it.postage : null,
              stock: it.sold ? 0 : 1,
              one_of_one: true,
              accept_offers: true,
            },
          };
        })
      : [];
    return {
      themeCode: code,
      categories,
      products,
      posts: [],
      pages: [],
      headerPages: [],
      isStall: true,
      sectionOverrides: {},
    };
  }

  // 3. Non-website store themes without showcase.ts (e.g. northform): use clean inlined fallback catalog
  if (!themeDef.websiteOnly) {
    return {
      themeCode: code,
      categories: NORTHFORM_FALLBACK_CATEGORIES,
      products: NORTHFORM_FALLBACK_PRODUCTS,
      posts: [],
      pages: [],
      headerPages: [],
      isStall: false,
      sectionOverrides: {},
    };
  }

  return {
    themeCode: code,
    categories: [],
    products: [],
    posts: [],
    pages: [],
    headerPages: [],
    isStall: false,
    sectionOverrides: {},
  };
}

export interface SeedDemoResult {
  seeded: boolean;
  reason?: "exempt" | "no_payload" | "has_owner_products";
  categoriesSeeded: number;
  productsSeeded: number;
  pagesSeeded: number;
  postsSeeded: number;
}

/**
 * Seeds a theme's full demo content into a store as real, editable `is_demo = true` records.
 * - Safe to retry: partial unique `(store_id, demo_seed_key)` prevents duplicates.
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
  const { count: ownerProductCount } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("store_id", storeId)
    .eq("is_demo", false);

  if ((ownerProductCount ?? 0) > 0) {
    return { ...empty, reason: "has_owner_products" };
  }

  // On theme switch (with zero owner products), replace only untouched demo records from the previous theme.
  if (options.mode === "switch") {
    await Promise.all([
      admin.from("products").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("categories").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("blog_posts").delete().eq("store_id", storeId).eq("is_demo", true),
      admin.from("store_pages").delete().eq("store_id", storeId).eq("is_demo", true),
    ]);
  }

  // 1. Seed categories (deduped by slug; idempotent on store_id, demo_seed_key)
  const catIdBySlug = new Map<string, string>();
  const catIdByIndex: string[] = [];
  if (payload.categories.length > 0) {
    const seenCatSlugs = new Set<string>();
    const catRows = payload.categories
      .map((cat, idx) => {
        const baseSlug = slugify(cat.name);
        let slug = baseSlug;
        let suffix = 2;
        while (seenCatSlugs.has(slug)) {
          slug = `${baseSlug}-${suffix++}`;
        }
        seenCatSlugs.add(slug);
        return {
          store_id: storeId,
          name: cat.name,
          slug,
          image_url: cat.image || null,
          active: true,
          sort_order: idx,
          is_demo: true,
          demo_seed_key: `${code}:cat:${idx}:${slug}`,
        };
      });
    const { error: catErr } = await admin
      .from("categories")
      .upsert(catRows, { onConflict: "store_id,slug", ignoreDuplicates: true });
    if (catErr) console.error("[seedDemoContent] categories upsert failed:", catErr.message);

    const { data: savedCats } = await admin
      .from("categories")
      .select("id, slug, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    const byKey = new Map<string, string>();
    for (const c of savedCats ?? []) {
      if (c.demo_seed_key) byKey.set(c.demo_seed_key, c.id);
      if (c.slug) catIdBySlug.set(c.slug, c.id);
    }
    catRows.forEach((r, idx) => {
      const id = byKey.get(r.demo_seed_key);
      if (id) catIdByIndex[idx] = id;
    });
  }

  // 2. Seed products (idempotent on store_id, demo_seed_key)
  let productsSeeded = 0;
  if (payload.products.length > 0) {
    const prodRows = payload.products.map((prod, idx) => {
      const slug = slugify(prod.name);
      const extra = (prod.extra ?? {}) as Record<string, unknown>;
      const imageUrls = [prod.image, ...(prod.gallery ?? [])].filter(Boolean);
      let categoryId: string | null = null;
      if (typeof extra.categoryName === "string" && extra.categoryName) {
        categoryId = catIdBySlug.get(slugify(extra.categoryName)) ?? null;
      } else if (catIdByIndex.length > 0) {
        categoryId = catIdByIndex[idx % catIdByIndex.length] ?? null;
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
        active: true,
        status: "active",
        visibility: "visible",
        sizes: Array.isArray(extra.sizes) ? extra.sizes : [],
        colors: Array.isArray(extra.colors) ? extra.colors : [],
        variants: extra.variants ?? [],
        custom_content: extra.custom_content ?? {},
        size_label: typeof extra.size_label === "string" ? extra.size_label : null,
        condition: typeof extra.condition === "string" ? extra.condition : null,
        postage_price: typeof extra.postage_price === "number" ? extra.postage_price : 0,
        one_of_one: typeof extra.one_of_one === "boolean" ? extra.one_of_one : false,
        accept_offers: typeof extra.accept_offers === "boolean" ? extra.accept_offers : false,
        pinned: payload.isStall && idx === 0,
        is_demo: true,
        demo_seed_key: `${code}:prod:${idx}:${slug}`,
      };
    });

    const { error: prodErr } = await admin
      .from("products")
      .upsert(prodRows, { onConflict: "store_id,demo_seed_key", ignoreDuplicates: true });
    if (prodErr) console.error("[seedDemoContent] products upsert failed:", prodErr.message);

    const { data: savedProds } = await admin
      .from("products")
      .select("id, category_id, demo_seed_key")
      .eq("store_id", storeId)
      .eq("is_demo", true);

    productsSeeded = (savedProds ?? []).length;

    // Link product_categories for any seeded product with a category_id
    const pcLinks = (savedProds ?? [])
      .filter((p) => p.category_id)
      .map((p) => ({ product_id: p.id, category_id: p.category_id }));
    if (pcLinks.length > 0) {
      await admin
        .from("product_categories")
        .upsert(pcLinks, { onConflict: "product_id,category_id", ignoreDuplicates: true });
    }
  }

  // 3. Seed demo pages (idempotent; respects starter pages already created by applyThemeStarterPages)
  let pagesSeeded = 0;
  if (payload.pages.length > 0) {
    const seenPageSlugs = new Set<string>();
    const pageRows = payload.pages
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
        is_demo: true,
        demo_seed_key: `${code}:page:${p.slug}`,
      }));
    const { error: pageErr } = await admin
      .from("store_pages")
      .upsert(pageRows, { onConflict: "store_id,slug", ignoreDuplicates: true });
    if (pageErr) console.error("[seedDemoContent] store_pages upsert failed:", pageErr.message);
    pagesSeeded = pageRows.length;
  }

  // 4. Seed demo blog posts (idempotent)
  let postsSeeded = 0;
  if (payload.posts.length > 0) {
    const nowIso = new Date().toISOString();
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
        cover_url: p.coverUrl ?? null,
        cover_alt: p.coverAlt ?? p.title,
        tags: p.tags ?? [],
        status: "published",
        published_at: nowIso,
        is_demo: true,
        demo_seed_key: `${code}:post:${p.slug}`,
      }));
    const { error: postErr } = await admin
      .from("blog_posts")
      .upsert(postRows, { onConflict: "store_id,slug", ignoreDuplicates: true });
    if (postErr) console.error("[seedDemoContent] blog_posts upsert failed:", postErr.message);
    postsSeeded = postRows.length;
  }

  // 5. Merge showcase sectionOverrides into store_theme_configs.theme_settings.sections
  //    (remap "showcase-cat-N" -> real seeded category UUID; skip demo logoImage so owner's store name shows)
  if (Object.keys(payload.sectionOverrides).length > 0) {
    const { data: cfgRow } = await admin
      .from("store_theme_configs")
      .select("theme_settings")
      .eq("store_id", storeId)
      .maybeSingle();

    const ts = (cfgRow?.theme_settings ?? null) as Record<string, unknown> | null;
    if (ts && typeof ts === "object") {
      const existingSections = ((ts.sections ?? {}) as Record<string, Record<string, unknown>>);
      const nextSections: Record<string, Record<string, unknown>> = { ...existingSections };
      for (const [secId, rawOverride] of Object.entries(payload.sectionOverrides)) {
        if (!rawOverride || typeof rawOverride !== "object") continue;
        const cleanOverride: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawOverride)) {
          if (secId === "header" && k === "logoImage") continue;
          if (typeof v === "string" && /^showcase-cat-(\d+)$/.test(v)) {
            const idx = Number(v.replace("showcase-cat-", "")) - 1;
            cleanOverride[k] = catIdByIndex[idx] ?? v;
          } else {
            cleanOverride[k] = v;
          }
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

  // 6. Seed showcase header menu when the store has no header menu items yet
  if (payload.headerPages.length > 0) {
    try {
      const { data: existingHeader } = await admin
        .from("store_menus")
        .select("id")
        .eq("store_id", storeId)
        .eq("location", "header")
        .maybeSingle();

      let menuId = existingHeader?.id as string | undefined;
      let hasItems = false;
      if (menuId) {
        const { count } = await admin
          .from("store_menu_items")
          .select("id", { count: "exact", head: true })
          .eq("menu_id", menuId);
        hasItems = (count ?? 0) > 0;
      } else {
        const created = await createStoreMenu(admin, {
          storeId,
          title: "Header menu",
          location: "header",
        });
        if (created.ok) menuId = created.menu.id;
      }

      if (menuId && !hasItems) {
        const toNavInput = (p: NavPage): NormalizedMenuItemInput => {
          const rawHref = p.href || (p.slug ? `/${p.slug.replace(/^\/+/, "")}` : "/");
          return {
            label: p.title,
            link_type: "custom",
            target_id: null,
            target_url: rawHref,
            open_in_new_tab: Boolean(p.openInNewTab),
            ...(p.children && p.children.length > 0
              ? { children: p.children.map(toNavInput) }
              : {}),
          };
        };
        await replaceStoreMenuAtomic(admin, {
          storeId,
          menuId,
          items: payload.headerPages.map(toNavInput),
        });
      }
    } catch (err) {
      console.error("[seedDemoContent] header menu seed failed:", err);
    }
  }

  return {
    seeded: true,
    categoriesSeeded: catIdByIndex.length,
    productsSeeded,
    pagesSeeded,
    postsSeeded,
  };
}
